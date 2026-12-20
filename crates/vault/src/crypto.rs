use crate::{Denied, Result};
use aes_gcm::{
    aead::{Aead, Payload},
    Aes256Gcm, KeyInit,
};
use argon2::{Algorithm, Argon2, AssociatedData, Block, Params, ParamsBuilder, Version};
use hkdf::Hkdf;
use sha2::Sha256;
use zeroize::Zeroizing;

pub type Id = [u8; 16];
pub type Key = Zeroizing<[u8; 32]>;
pub const HEADER: usize = 59;
const PROFILE: [u32; 3] = [65536, 3, 4];

pub fn random<const N: usize>() -> Result<[u8; N]> {
    let mut bytes = [0; N];
    getrandom::fill(&mut bytes).map_err(|_| Denied)?;
    Ok(bytes)
}

pub fn fresh_key() -> Result<Key> {
    let mut key = Key::default();
    getrandom::fill(&mut *key).map_err(|_| Denied)?;
    Ok(key)
}

fn derive(ctx: &Argon2<'_>, password: &[u8], salt: &[u8], blocks: usize) -> Result<Key> {
    let mut memory = Zeroizing::new(Vec::new());
    memory.try_reserve_exact(blocks).map_err(|_| Denied)?;
    memory.resize(blocks, Block::default());
    let mut key = Key::default();
    ctx.hash_password_into_with_memory(password, salt, key.as_mut(), memory.as_mut_slice())
        .map_err(|_| Denied)?;
    Ok(key)
}

pub fn password_key(password: &[u8], salt: &Id) -> Result<Key> {
    let [memory, passes, lanes] = PROFILE;
    let params = Params::new(memory, passes, lanes, Some(32)).map_err(|_| Denied)?;
    derive(
        &Argon2::new(Algorithm::Argon2id, Version::V0x13, params),
        password,
        salt,
        memory as usize,
    )
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Purpose {
    Wrap,
    Index,
    Record,
}

impl Purpose {
    fn suite(self) -> [u8; 3] {
        match self {
            Self::Wrap => [1, 1, 1],
            Self::Index => [1, 1, 2],
            Self::Record => [1, 1, 3],
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub struct Header {
    pub purpose: Purpose,
    pub vault: Id,
    pub key: Id,
    pub generation: u64,
}

pub struct KeyHandle {
    expected: Header,
    material: Key,
}

impl KeyHandle {
    fn bind(expected: Header, material: Key) -> Result<Self> {
        if expected.generation == 0
            || (expected.purpose == Purpose::Wrap && expected.generation != 1)
        {
            return Err(Denied);
        }
        Ok(Self { expected, material })
    }
}

pub struct SealKey(KeyHandle);

impl SealKey {
    pub fn fresh_record(header: Header) -> Result<Self> {
        if header.purpose != Purpose::Record {
            return Err(Denied);
        }
        Ok(Self(KeyHandle::bind(header, fresh_key()?)?))
    }

    pub fn matches(&self, existing: &KeyHandle) -> bool {
        self.0.same_material(existing)
    }
}

impl KeyHandle {
    pub fn restore_record(header: Header, bytes: &[u8]) -> Result<Self> {
        if header.purpose != Purpose::Record || bytes.len() != 32 {
            return Err(Denied);
        }
        let mut key = Key::default();
        key.copy_from_slice(bytes);
        Self::bind(header, key)
    }

    pub fn append_record(&self, expected: Header, index: &mut Zeroizing<Vec<u8>>) -> Result<()> {
        if expected != self.expected || expected.purpose != Purpose::Record {
            return Err(Denied);
        }
        index.extend_from_slice(&self.material[..]);
        Ok(())
    }

    pub fn same_material(&self, other: &Self) -> bool {
        self.material == other.material
    }
}

impl Header {
    fn admit(&self, blob: &[u8]) -> Result<()> {
        if !blob.starts_with(&self.purpose.suite()) {
            return Err(Denied);
        }
        Ok(())
    }

    fn prefix(&self) -> Vec<u8> {
        let mut out = self.purpose.suite().to_vec();
        out.extend(self.vault);
        out.extend(self.key);
        out.extend(self.generation.to_be_bytes());
        out
    }

    fn bytes(&self, nonce: [u8; 12], len: u32) -> Vec<u8> {
        let mut out = self.prefix();
        out.extend(nonce);
        out.extend(len.to_be_bytes());
        out
    }

    fn index_key(&self, root: &Root, salt: &[u8]) -> Result<KeyHandle> {
        if self.purpose != Purpose::Index || self.vault != root.vault || salt.len() != 32 {
            return Err(Denied);
        }
        let mut key = Key::default();
        let mut info = self.prefix();
        info.extend(root.id);
        Hkdf::<Sha256>::new(Some(salt), &root.key[..])
            .expand(&info, key.as_mut())
            .map_err(|_| Denied)?;
        KeyHandle::bind(*self, key)
    }

    pub fn seal_index(&self, root: &Root, schema: u8, data: &[u8]) -> Result<Vec<u8>> {
        if !matches!(schema, 1 | 2) {
            return Err(Denied);
        }
        let mut prefix = random::<32>()?.to_vec();
        let key = SealKey(self.index_key(root, &prefix)?);
        prefix.push(schema);
        let context = [root.id.as_slice(), &prefix].concat();
        prefix.extend(self.seal(key, &context, data)?.0);
        Ok(prefix)
    }

    pub fn open_index(&self, root: &Root, blob: &[u8]) -> Result<Zeroizing<Vec<u8>>> {
        let sealed = blob.get(33..).ok_or(Denied)?;
        self.admit(sealed)?;
        let key = self.index_key(root, &blob[..32])?;
        let context = [root.id.as_slice(), &blob[..33]].concat();
        self.open(&key, &context, sealed)
    }

    pub fn seal(&self, key: SealKey, context: &[u8], msg: &[u8]) -> Result<(Vec<u8>, KeyHandle)> {
        let SealKey(key) = key;
        if key.expected != *self {
            return Err(Denied);
        }
        let nonce = random()?;
        let mut out = self.bytes(nonce, (msg.len() + 16).try_into().map_err(|_| Denied)?);
        let aad = [out.as_slice(), context].concat();
        let cipher = Aes256Gcm::new_from_slice(&key.material[..]).map_err(|_| Denied)?;
        let encrypted = cipher
            .encrypt(&nonce.into(), Payload { msg, aad: &aad })
            .map_err(|_| Denied)?;
        out.extend(encrypted);
        Ok((out, key))
    }

    pub fn open(&self, key: &KeyHandle, context: &[u8], blob: &[u8]) -> Result<Zeroizing<Vec<u8>>> {
        self.admit(blob)?;
        if key.expected != *self {
            return Err(Denied);
        }
        let msg = blob.get(HEADER..).ok_or(Denied)?;
        let nonce: [u8; 12] = blob[43..55].try_into().map_err(|_| Denied)?;
        if msg.len() < 16
            || self.bytes(nonce, msg.len().try_into().map_err(|_| Denied)?) != blob[..HEADER]
        {
            return Err(Denied);
        }
        let aad = [&blob[..HEADER], context].concat();
        let cipher = Aes256Gcm::new_from_slice(&key.material[..]).map_err(|_| Denied)?;
        cipher
            .decrypt(&nonce.into(), Payload { msg, aad: &aad })
            .map(Zeroizing::new)
            .map_err(|_| Denied)
    }
}

pub struct Root {
    pub vault: Id,
    pub id: Id,
    pub key: Key,
}

pub struct Envelope {
    pub header: Header,
    pub binding: Id,
    pub master: Id,
    pub salt: Id,
    pub profile: [u32; 3],
    pub blob: Vec<u8>,
}

impl Envelope {
    #[cfg(any(test, apb_hosted))]
    pub fn encode(&self) -> Zeroizing<Vec<u8>> {
        let mut bytes = Zeroizing::new(self.context());
        bytes.extend_from_slice(&self.blob);
        bytes
    }

    #[cfg(any(test, apb_hosted))]
    pub fn decode(bytes: &[u8]) -> Result<Self> {
        if bytes.len() != 62 + HEADER + 48 || bytes[32..34] != [2, 19] {
            return Err(Denied);
        }
        let blob = &bytes[62..];
        let item = Self {
            header: Header {
                purpose: Purpose::Wrap,
                vault: blob[3..19].try_into().map_err(|_| Denied)?,
                key: blob[19..35].try_into().map_err(|_| Denied)?,
                generation: 1,
            },
            binding: bytes[..16].try_into().map_err(|_| Denied)?,
            master: bytes[16..32].try_into().map_err(|_| Denied)?,
            salt: bytes[34..50].try_into().map_err(|_| Denied)?,
            profile: PROFILE,
            blob: blob.to_vec(),
        };
        item.header.admit(blob)?;
        if item.context() != bytes[..62] || item.header.prefix() != blob[..43] {
            return Err(Denied);
        }
        Ok(item)
    }

    fn context(&self) -> Vec<u8> {
        let mut aad = self.binding.to_vec();
        aad.extend(self.master);
        aad.extend([2, 19]);
        aad.extend(self.salt);
        for n in self.profile {
            aad.extend(n.to_be_bytes());
        }
        aad
    }

    pub fn create(binding: Id, password: &[u8]) -> Result<Self> {
        let mut item = Self {
            header: Header {
                purpose: Purpose::Wrap,
                vault: random()?,
                key: random()?,
                generation: 1,
            },
            binding,
            master: random()?,
            salt: random()?,
            profile: PROFILE,
            blob: Vec::new(),
        };
        let key = SealKey(KeyHandle::bind(
            item.header,
            password_key(password, &item.salt)?,
        )?);
        item.blob = item.header.seal(key, &item.context(), &fresh_key()?[..])?.0;
        Ok(item)
    }

    pub fn unlock(&self, binding: Id, password: &[u8]) -> Result<Root> {
        self.header.admit(&self.blob)?;
        if self.binding != binding
            || self.header.purpose != Purpose::Wrap
            || self.header.generation != 1
            || self.profile != PROFILE
            || self.blob.len() != HEADER + 48
            || self.blob[..43] != self.header.prefix()
        {
            return Err(Denied);
        }
        let wrapping = KeyHandle::bind(self.header, password_key(password, &self.salt)?)?;
        let plain = self.header.open(&wrapping, &self.context(), &self.blob)?;
        let mut key = Key::default();
        key.copy_from_slice(&plain);
        Ok(Root {
            vault: self.header.vault,
            id: self.master,
            key,
        })
    }
}

pub fn vectors() -> Result<()> {
    let cipher = Aes256Gcm::new_from_slice(&[0; 32]).map_err(|_| Denied)?;
    let tag = cipher
        .encrypt(&[0; 12].into(), &[][..])
        .map_err(|_| Denied)?;
    let mut out = [0; 42];
    Hkdf::<Sha256>::new(
        Some(&[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]),
        &[0x0b; 22],
    )
    .expand(
        &[240, 241, 242, 243, 244, 245, 246, 247, 248, 249],
        &mut out,
    )
    .map_err(|_| Denied)?;
    let params = ParamsBuilder::new()
        .m_cost(32)
        .t_cost(3)
        .p_cost(4)
        .data(AssociatedData::new(&[4; 12]).map_err(|_| Denied)?)
        .build()
        .map_err(|_| Denied)?;
    let ctx = Argon2::new_with_secret(&[3; 8], Algorithm::Argon2id, Version::V0x13, params)
        .map_err(|_| Denied)?;
    let key = derive(&ctx, &[1; 32], &[2; 16], 32)?;
    let header = Header {
        purpose: Purpose::Wrap,
        vault: [0; 16],
        key: [0; 16],
        generation: 1,
    };
    let mut golden = [0; HEADER];
    golden[..3].fill(1);
    golden[42] = 1;
    golden[58] = 48;
    if header.bytes([0; 12], 48) != golden
        || tag
            != [
                0x53, 0x0f, 0x8a, 0xfb, 0xc7, 0x45, 0x36, 0xb9, 0xa9, 0x63, 0xb4, 0xf1, 0xc4, 0xcb,
                0x73, 0x8b,
            ]
        || out
            != [
                0x3c, 0xb2, 0x5f, 0x25, 0xfa, 0xac, 0xd5, 0x7a, 0x90, 0x43, 0x4f, 0x64, 0xd0, 0x36,
                0x2f, 0x2a, 0x2d, 0x2d, 0x0a, 0x90, 0xcf, 0x1a, 0x5a, 0x4c, 0x5d, 0xb0, 0x2d, 0x56,
                0xec, 0xc4, 0xc5, 0xbf, 0x34, 0x00, 0x72, 0x08, 0xd5, 0xb8, 0x87, 0x18, 0x58, 0x65,
            ]
        || *key
            != [
                0x0d, 0x64, 0x0d, 0xf5, 0x8d, 0x78, 0x76, 0x6c, 0x08, 0xc0, 0x37, 0xa3, 0x4a, 0x8b,
                0x53, 0xc9, 0xd0, 0x1e, 0xf0, 0x45, 0x2d, 0x75, 0xb6, 0x5e, 0xb5, 0x25, 0x20, 0xe9,
                0x6b, 0x01, 0xe6, 0x59,
            ]
    {
        return Err(Denied);
    }
    Ok(())
}

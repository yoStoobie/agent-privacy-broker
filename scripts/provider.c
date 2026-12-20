#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#ifdef _WIN32
#include <windows.h>
#include <psapi.h>
#else
#include <sys/resource.h>
#endif
#include <openssl/ssl.h>
#include <openssl/err.h>
#ifndef OPENSSL_NO_SOCK
#error The synthetic provider requires no-sock
#endif
#include <openssl/provider.h>
#include <openssl/x509v3.h>

#define CHECK(x) do { if (!(x)) { fprintf(stderr, "provider check failed at line %d\n", __LINE__); exit(1); } } while (0)

static double now_us(void) {
#ifdef _WIN32
    LARGE_INTEGER frequency, ticks;
    CHECK(QueryPerformanceFrequency(&frequency) && QueryPerformanceCounter(&ticks));
    return 1000000.0 * ticks.QuadPart / frequency.QuadPart;
#else
    struct timespec t;
    CHECK(clock_gettime(CLOCK_MONOTONIC, &t) == 0);
    return 1000000.0 * t.tv_sec + t.tv_nsec / 1000.0;
#endif
}

static double peak_mib(void) {
#ifdef _WIN32
    PROCESS_MEMORY_COUNTERS counters;
    CHECK(GetProcessMemoryInfo(GetCurrentProcess(), &counters, sizeof(counters)));
    return counters.PeakWorkingSetSize / 1048576.0;
#else
    struct rusage r;
    CHECK(getrusage(RUSAGE_SELF, &r) == 0);
#ifdef __APPLE__
    return r.ru_maxrss / 1048576.0;
#else
    return r.ru_maxrss / 1024.0;
#endif
#endif
}

static void extension(X509 *cert, int nid, const char *value) {
    X509_EXTENSION *ext = X509V3_EXT_conf_nid(NULL, NULL, nid, value);
    CHECK(ext && X509_add_ext(cert, ext, -1));
    X509_EXTENSION_free(ext);
}

static X509 *certificate(EVP_PKEY *key, int id, int server, X509 *ca, EVP_PKEY *issuer) {
    const char *names[] = {"synthetic.invalid", "client.invalid", "server.invalid"};
    X509 *cert = X509_new();
    CHECK(cert && X509_set_version(cert, 2) && X509_set_pubkey(cert, key));
    CHECK(ASN1_INTEGER_set(X509_get_serialNumber(cert), id + 1));
    CHECK(X509_gmtime_adj(X509_getm_notBefore(cert), -60));
    CHECK(X509_gmtime_adj(X509_getm_notAfter(cert), ca ? 3600 : 86400));
    X509_NAME *subject = X509_get_subject_name(cert);
    CHECK(X509_NAME_add_entry_by_txt(subject, "CN", MBSTRING_ASC,
          (const unsigned char *)names[id], -1, -1, 0));
    CHECK(X509_set_issuer_name(cert, ca ? X509_get_subject_name(ca) : subject));
    extension(cert, NID_basic_constraints, ca ? "critical,CA:FALSE" : "critical,CA:TRUE");
    extension(cert, NID_key_usage, ca ? "critical,digitalSignature" : "critical,keyCertSign");
    if (ca) {
        extension(cert, NID_ext_key_usage, server ? "serverAuth" : "clientAuth");
        extension(cert, NID_subject_alt_name, id == 1 ? "DNS:client.invalid" : "DNS:server.invalid");
    }
    CHECK(X509_sign(cert, issuer, EVP_sha256()) > 0);
    return cert;
}

static SSL_CTX *peer(int id, int server, X509 *ca, EVP_PKEY *issuer) {
    SSL_CTX *ctx = SSL_CTX_new(TLS_method());
    EVP_PKEY *key = EVP_PKEY_Q_keygen(NULL, NULL, "EC", "P-256");
    CHECK(ctx && key);
    X509 *cert = certificate(key, id, server, ca, issuer);
    CHECK(SSL_CTX_use_certificate(ctx, cert) && SSL_CTX_use_PrivateKey(ctx, key));
    CHECK(X509_STORE_add_cert(SSL_CTX_get_cert_store(ctx), ca));
    CHECK(SSL_CTX_set_min_proto_version(ctx, TLS1_3_VERSION));
    CHECK(SSL_CTX_set_max_proto_version(ctx, TLS1_3_VERSION));
    CHECK(SSL_CTX_set1_groups_list(ctx, "X25519MLKEM768"));
    CHECK(SSL_CTX_set1_sigalgs_list(ctx, "ecdsa_secp256r1_sha256"));
    CHECK(SSL_CTX_set_num_tickets(ctx, 0));
    SSL_CTX_set_verify(ctx, SSL_VERIFY_PEER | SSL_VERIFY_FAIL_IF_NO_PEER_CERT, NULL);
    SSL_CTX_set_session_cache_mode(ctx, SSL_SESS_CACHE_OFF);
    X509_free(cert);
    EVP_PKEY_free(key);
    return ctx;
}

static size_t sent[2];

enum scenario {
    NORMAL, REVERSED, WRONG_SERVER, WRONG_CLIENT, EXPIRED_SERVER, EXPIRED_CLIENT,
    UNTRUSTED_SERVER, UNTRUSTED_CLIENT, NO_CLIENT_CERT, CLASSICAL, OLD_TLS,
    MALFORMED, OVERSIZED, STALLED
};

static void check_failure(SSL *s, int side, enum scenario test, int error) {
    CHECK(error == SSL_ERROR_SSL);
    int reason = ERR_GET_REASON(ERR_peek_last_error());
    long verify = SSL_get_verify_result(s);
    switch (test) {
    case WRONG_SERVER:
    case WRONG_CLIENT:
        CHECK(side == (test == WRONG_CLIENT) && verify == X509_V_ERR_HOSTNAME_MISMATCH);
        break;
    case EXPIRED_SERVER:
    case EXPIRED_CLIENT:
        CHECK(side == (test == EXPIRED_CLIENT) && verify == X509_V_ERR_CERT_HAS_EXPIRED);
        break;
    case UNTRUSTED_SERVER:
    case UNTRUSTED_CLIENT:
        CHECK(side == (test == UNTRUSTED_CLIENT) &&
              (verify == X509_V_ERR_UNABLE_TO_GET_ISSUER_CERT_LOCALLY ||
               verify == X509_V_ERR_SELF_SIGNED_CERT_IN_CHAIN ||
               verify == X509_V_ERR_UNABLE_TO_VERIFY_LEAF_SIGNATURE));
        break;
    case NO_CLIENT_CERT:
        CHECK(side == 1 && reason == SSL_R_PEER_DID_NOT_RETURN_A_CERTIFICATE);
        break;
    case CLASSICAL:
        CHECK(side == 1 && (reason == SSL_R_NO_SUITABLE_KEY_SHARE || reason == SSL_R_NO_SHARED_GROUPS));
        break;
    case OLD_TLS:
        CHECK(side == 1 && reason == SSL_R_UNSUPPORTED_PROTOCOL);
        break;
    case MALFORMED: {
        int bad_record = 0;
        unsigned long code;
        while ((code = ERR_get_error()) != 0) {
            if (ERR_GET_LIB(code) == ERR_LIB_SSL &&
                ERR_GET_REASON(code) == SSL_R_DECRYPTION_FAILED_OR_BAD_RECORD_MAC)
                bad_record = 1;
        }
        CHECK(side == 0 && bad_record);
        break;
    }
    default:
        CHECK(0);
    }
}

static void corrupt_fixture_record(BIO **pipes) {
    unsigned char flight[16384];
    int n = BIO_read(pipes[0], flight, sizeof(flight));
    CHECK(n > 5 && BIO_ctrl_pending(pipes[0]) == 0);
    int at = 0;
    while (at + 5 <= n && flight[at] != SSL3_RT_APPLICATION_DATA)
        at += 5 + 256 * flight[at + 3] + flight[at + 4];
    CHECK(at + 5 < n && flight[at] == SSL3_RT_APPLICATION_DATA);
    flight[at + 5] ^= 1;
    CHECK(BIO_write(pipes[1], flight, n) == n);
}

static double handshake(SSL_CTX **ctx, enum scenario test, int report) {
    SSL *ends[2] = {SSL_new(ctx[0]), SSL_new(ctx[1])};
    BIO *pipes[2];
    CHECK(ends[0] && ends[1] && BIO_new_bio_pair(&pipes[0], 16384, &pipes[1], 16384));
    for (int i = 0; i < 2; i++) {
        SSL_set_bio(ends[i], pipes[i], pipes[i]);
        const char *expected = (i ^ (test == REVERSED)) ? "client.invalid" : "server.invalid";
        if (test == (i ? WRONG_CLIENT : WRONG_SERVER)) expected = "mismatch.invalid";
        CHECK(SSL_set1_host(ends[i], expected));
        if (test == (i ? EXPIRED_CLIENT : EXPIRED_SERVER))
            X509_VERIFY_PARAM_set_time(SSL_get0_param(ends[i]), time(NULL) + 7200);
        if (test == (i ? UNTRUSTED_CLIENT : UNTRUSTED_SERVER)) {
            X509_STORE *empty = X509_STORE_new();
            CHECK(empty && SSL_set0_verify_cert_store(ends[i], empty));
        }
    }
    SSL_set_connect_state(ends[0]);
    SSL_set_accept_state(ends[1]);
    if (test == CLASSICAL || test == OLD_TLS)
        CHECK(SSL_set1_groups_list(ends[0], "X25519"));
    if (test == OLD_TLS) {
        CHECK(SSL_set_min_proto_version(ends[0], TLS1_2_VERSION));
        CHECK(SSL_set_max_proto_version(ends[0], TLS1_2_VERSION));
    }
    if (test == NO_CLIENT_CERT) SSL_certs_clear(ends[0]);
    double start = now_us();
    double deadline = start + 5000000;
    size_t limit = test == OVERSIZED ? 128 : 262144;
    int refused = 0;
    for (int round = 0; round < 32 && !refused; round++) {
        for (int i = 0; i < 2; i++) {
            if (SSL_is_init_finished(ends[i])) continue;
            double now = test == STALLED && i ? deadline : now_us();
            if (now >= deadline) {
                CHECK(test == STALLED && i == 1 && BIO_ctrl_pending(pipes[1]) > 0);
                refused = 1;
                break;
            }
            ERR_clear_error();
            int rc = SSL_do_handshake(ends[i]);
            if (rc != 1) {
                int error = SSL_get_error(ends[i], rc);
                if (error != SSL_ERROR_WANT_READ && error != SSL_ERROR_WANT_WRITE) {
                    check_failure(ends[i], i, test, error);
                    refused = 1;
                    break;
                }
            }
            if (BIO_number_written(pipes[0]) + BIO_number_written(pipes[1]) > limit) {
                CHECK(test == OVERSIZED && i == 0);
                refused = 1;
                break;
            }
            if (test == MALFORMED && round == 0 && i == 1) corrupt_fixture_record(pipes);
        }
        if (SSL_is_init_finished(ends[0]) && SSL_is_init_finished(ends[1])) break;
    }
    double elapsed = now_us() - start;
    CHECK(refused == (test != NORMAL && test != REVERSED));
    if (!refused) {
        for (int i = 0; i < 2; i++) {
            SSL *s = ends[i];
            CHECK(SSL_is_init_finished(s) && !SSL_session_reused(s) && SSL_version(s) == TLS1_3_VERSION);
            CHECK(SSL_get0_peer_certificate(s) && SSL_get_verify_result(s) == X509_V_OK);
            CHECK(SSL_get0_group_name(s) && strcmp(SSL_get0_group_name(s), "X25519MLKEM768") == 0);
            size_t bytes = (size_t)BIO_number_written(pipes[i]);
            CHECK(bytes && bytes < limit);
            if (bytes > sent[i]) sent[i] = bytes;
            if (report) printf("APB15 reversed=%d role=%s protocol=%s group=%s peer=verified auth=ECDSA-P256-SHA256 bytes=%zu\n",
                               test == REVERSED, i ? "server" : "client", SSL_get_version(s), SSL_get0_group_name(s), bytes);
        }
    }
    SSL_free(ends[0]);
    SSL_free(ends[1]);
    ERR_clear_error();
    CHECK(now_us() < deadline);
    return elapsed;
}

static void tls_checks(SSL_CTX **ctx, X509 *ca, EVP_PKEY *issuer) {
    double start = now_us();
    handshake(ctx, NORMAL, 1);
    SSL_CTX *reverse[2] = {peer(2, 0, ca, issuer), peer(1, 1, ca, issuer)};
    handshake(reverse, REVERSED, 1);
    SSL_CTX_free(reverse[0]);
    SSL_CTX_free(reverse[1]);
    for (int test = WRONG_SERVER; test <= STALLED; test++) handshake(ctx, (enum scenario)test, 0);
    OSSL_LIB_CTX *isolated = OSSL_LIB_CTX_new();
    CHECK(isolated);
    OSSL_PROVIDER *empty = OSSL_PROVIDER_load(isolated, "null");
    CHECK(empty && !OSSL_PROVIDER_available(isolated, "default"));
    CHECK(SSL_CTX_new_ex(isolated, "provider=default", TLS_method()) == NULL);
    CHECK(OSSL_PROVIDER_unload(empty));
    OSSL_LIB_CTX_free(isolated);
    ERR_clear_error();
    printf("APB15 refused=13 identities=both expiry=both trust=both missing-cert classical tls12 malformed size timeout missing-provider sockets=disabled elapsed_us=%.0f\n",
           now_us() - start);
}

static unsigned char message[1024] = "APB synthetic benchmark v1";
static unsigned char signature[3309];

static double manifest(EVP_PKEY *key, int sign) {
    unsigned char domain[] = "apb.synthetic.bench.v1";
    OSSL_PARAM params[] = {
        OSSL_PARAM_octet_string("context-string", domain, sizeof(domain) - 1),
        OSSL_PARAM_END
    };
    EVP_MD_CTX *ctx = EVP_MD_CTX_new();
    CHECK(ctx);
    size_t len = sizeof(signature);
    double start = now_us();
    if (sign) {
        CHECK(EVP_DigestSignInit_ex(ctx, NULL, NULL, NULL, NULL, key, params) == 1);
        CHECK(EVP_DigestSign(ctx, signature, &len, message, sizeof(message)) == 1);
        CHECK(len == sizeof(signature));
    } else {
        CHECK(EVP_DigestVerifyInit_ex(ctx, NULL, NULL, NULL, NULL, key, params) == 1);
        CHECK(EVP_DigestVerify(ctx, signature, len, message, sizeof(message)) == 1);
    }
    double elapsed = now_us() - start;
    EVP_MD_CTX_free(ctx);
    return elapsed;
}

enum { MANIFEST_BYTES = 43, SIGNATURE_BYTES = 3309, EXPIRES = 1700000100 };

static const unsigned char canonical[MANIFEST_BYTES] = {
    0x41, 0x50, 0x42, 0x4d, 1, 1, 1, 0x65, 0x53, 0xf1, 0x64,
    0xb6, 0x4b, 0x14, 0x29, 0xd2, 0xb5, 0x23, 0xcc, 0x6f, 0x54, 0x78, 0x75,
    0x5e, 0xbe, 0x3b, 0xf1, 0x56, 0xab, 0x0b, 0x36, 0xc8, 0xe4, 0x87, 0x17,
    0x05, 0x1b, 0x86, 0x84, 0xe1, 0x18, 0x33, 0x7f
};

static const char fixture_domain[] = "apb.synthetic.manifest.v1";

static void sign_fixture(EVP_PKEY *key, const unsigned char *bytes, const char *domain,
                         unsigned char *sig) {
    OSSL_PARAM params[] = {
        OSSL_PARAM_octet_string("context-string", (void *)domain, strlen(domain)),
        OSSL_PARAM_END
    };
    EVP_MD_CTX *ctx = EVP_MD_CTX_new();
    size_t size = SIGNATURE_BYTES;
    CHECK(ctx && EVP_PKEY_is_a(key, "ML-DSA-65"));
    CHECK(EVP_DigestSignInit_ex(ctx, NULL, NULL, NULL, "provider=default", key, params) == 1);
    CHECK(EVP_DigestSign(ctx, sig, &size, bytes, MANIFEST_BYTES) == 1 && size == SIGNATURE_BYTES);
    EVP_MD_CTX_free(ctx);
}

static int verify_fixture(EVP_PKEY *pin, const unsigned char *bytes, size_t length,
                          const unsigned char *sig, size_t siglen, uint64_t now) {
    if (length != sizeof(canonical) || siglen != SIGNATURE_BYTES ||
        memcmp(bytes, canonical, sizeof(canonical)) != 0 || now >= EXPIRES ||
        !EVP_PKEY_is_a(pin, "ML-DSA-65")) return 0;
    OSSL_PARAM params[] = {
        OSSL_PARAM_octet_string("context-string", (void *)fixture_domain, sizeof(fixture_domain) - 1),
        OSSL_PARAM_END
    };
    EVP_MD_CTX *ctx = EVP_MD_CTX_new();
    CHECK(ctx && EVP_DigestVerifyInit_ex(ctx, NULL, NULL, NULL, "provider=default", pin, params) == 1);
    int verified = EVP_DigestVerify(ctx, sig, siglen, bytes, length);
    EVP_MD_CTX_free(ctx);
    CHECK(verified == 0 || verified == 1);
    return verified;
}

static void manifest_checks(EVP_PKEY *key, EVP_PKEY *pin) {
    static const unsigned char artifact[] = "APB-M1A-SYNTHETIC-ARTIFACT-V1";
    unsigned char bytes[MANIFEST_BYTES + 1] = {'A', 'P', 'B', 'M', 1, 1, 1};
    unsigned char sig[SIGNATURE_BYTES + 1] = {0};
    size_t digest_len = 0;
    for (int i = 0; i < 4; i++) bytes[7 + i] = (unsigned char)(EXPIRES >> (24 - 8 * i));
    CHECK(EVP_Q_digest(NULL, "SHA256", "provider=default", artifact, sizeof(artifact) - 1,
                       bytes + 11, &digest_len) && digest_len == 32);
    CHECK(memcmp(bytes, canonical, MANIFEST_BYTES) == 0);
    sign_fixture(key, bytes, fixture_domain, sig);
    CHECK(verify_fixture(pin, bytes, MANIFEST_BYTES, sig, SIGNATURE_BYTES, EXPIRES - 1));
    CHECK(!verify_fixture(pin, bytes, MANIFEST_BYTES, sig, SIGNATURE_BYTES, EXPIRES));
    CHECK(!verify_fixture(pin, bytes, MANIFEST_BYTES, sig, SIGNATURE_BYTES, EXPIRES + 1));
    for (int delta = -1; delta <= 1; delta += 2) {
        CHECK(!verify_fixture(pin, bytes, MANIFEST_BYTES + delta, sig, SIGNATURE_BYTES, EXPIRES - 1));
        CHECK(!verify_fixture(pin, bytes, MANIFEST_BYTES, sig, SIGNATURE_BYTES + delta, EXPIRES - 1));
    }
    sig[0] ^= 1;
    CHECK(!verify_fixture(pin, bytes, MANIFEST_BYTES, sig, SIGNATURE_BYTES, EXPIRES - 1));
    sign_fixture(key, bytes, "apb.synthetic.bench.v1", sig);
    CHECK(!verify_fixture(pin, bytes, MANIFEST_BYTES, sig, SIGNATURE_BYTES, EXPIRES - 1));
    EVP_PKEY *wrong = EVP_PKEY_Q_keygen(NULL, NULL, "ML-DSA-65");
    CHECK(wrong && EVP_PKEY_eq(wrong, pin) == 0);
    sign_fixture(wrong, bytes, fixture_domain, sig);
    EVP_PKEY_free(wrong);
    CHECK(!verify_fixture(pin, bytes, MANIFEST_BYTES, sig, SIGNATURE_BYTES, EXPIRES - 1));
    static const unsigned char mutations[][2] = {
        {0, 0}, {4, 0}, {4, 2}, {5, 255}, {6, 2}, {10, 0}, {11, 0}
    };
    for (size_t i = 0; i < sizeof(mutations) / sizeof(mutations[0]); i++) {
        unsigned int at = mutations[i][0];
        bytes[at] = mutations[i][1];
        sign_fixture(key, bytes, fixture_domain, sig);
        CHECK(!verify_fixture(pin, bytes, MANIFEST_BYTES, sig, SIGNATURE_BYTES, EXPIRES - 1));
        bytes[at] = canonical[at];
    }
    puts("APB16 fixture=APBM-v1 ML-DSA-65 canonical=pass expiry=pass bounds=pass signature=pass context=pass key=pass policy=pass");
}

static int compare(const void *left, const void *right) {
    double a = *(const double *)left, b = *(const double *)right;
    return (a > b) - (a < b);
}

int main(int argc, char **argv) {
    CHECK(argc == 2 && OPENSSL_init_ssl(OPENSSL_INIT_NO_LOAD_CONFIG, NULL));
    CHECK(strcmp(OpenSSL_version(OPENSSL_VERSION_STRING), "3.5.10") == 0);
    OSSL_PROVIDER *provider = OSSL_PROVIDER_load(NULL, "default");
    CHECK(provider && EVP_set_default_properties(NULL, "provider=default"));
    int tls = strcmp(argv[1], "tls") == 0;
    int generate = strcmp(argv[1], "keygen") == 0;
    int sign = strcmp(argv[1], "sign") == 0;
    CHECK(tls || generate || sign || strcmp(argv[1], "verify") == 0);
    SSL_CTX *ctx[2] = {NULL, NULL};
    EVP_PKEY *key = NULL, *pub = NULL;
    if (tls) {
        EVP_PKEY *issuer = EVP_PKEY_Q_keygen(NULL, NULL, "EC", "P-256");
        CHECK(issuer);
        X509 *ca = certificate(issuer, 0, 0, NULL, issuer);
        ctx[0] = peer(1, 0, ca, issuer);
        ctx[1] = peer(2, 1, ca, issuer);
        tls_checks(ctx, ca, issuer);
        X509_free(ca);
        EVP_PKEY_free(issuer);
    } else if (!generate) {
        key = EVP_PKEY_Q_keygen(NULL, NULL, "ML-DSA-65");
        unsigned char raw[1952];
        size_t size = sizeof(raw);
        CHECK(key && EVP_PKEY_get_raw_public_key(key, raw, &size) && size == sizeof(raw));
        pub = EVP_PKEY_new_raw_public_key_ex(NULL, "ML-DSA-65", NULL, raw, size);
        CHECK(pub);
        if (!sign) manifest(key, 1);
    }
    double samples[100], cold = 0;
    for (int i = -11; i < 100; i++) {
        double elapsed;
        if (tls) elapsed = handshake(ctx, NORMAL, 0);
        else if (generate) {
            double start = now_us();
            EVP_PKEY *fresh = EVP_PKEY_Q_keygen(NULL, NULL, "ML-DSA-65");
            elapsed = now_us() - start;
            CHECK(fresh && EVP_PKEY_get_size(fresh) == sizeof(signature));
            EVP_PKEY_free(fresh);
        } else {
            elapsed = manifest(sign ? key : pub, sign);
            if (sign) manifest(pub, 0);
        }
        CHECK(elapsed > 0 && elapsed <= 5000000);
        if (i == -11) cold = elapsed;
        if (i >= 0) samples[i] = elapsed;
    }
    if (sign) manifest_checks(key, pub);
    qsort(samples, 100, sizeof(double), compare);
    double peak = peak_mib();
    CHECK(peak > 0 && peak <= 512);
    printf("APB13 %s n=100 cold_us=%.2f p50_us=%.2f p95_us=%.2f p99_us=%.2f peak_MiB=%.2f\n",
           argv[1], cold, samples[49], samples[94], samples[98], peak);
    if (tls) printf("TLS1.3 X25519MLKEM768 mutual auth max_client_bytes=%zu max_server_bytes=%zu\n", sent[0], sent[1]);
    else if (sign) puts("ML-DSA-65 public_bytes=1952 signature_bytes=3309");
    SSL_CTX_free(ctx[0]);
    SSL_CTX_free(ctx[1]);
    EVP_PKEY_free(key);
    EVP_PKEY_free(pub);
    CHECK(OSSL_PROVIDER_unload(provider));
    return 0;
}

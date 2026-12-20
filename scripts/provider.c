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

static X509 *certificate(EVP_PKEY *key, int id, X509 *ca, EVP_PKEY *issuer) {
    const char *names[] = {"synthetic.invalid", "client.invalid", "server.invalid"};
    X509 *cert = X509_new();
    CHECK(cert && X509_set_version(cert, 2) && X509_set_pubkey(cert, key));
    CHECK(ASN1_INTEGER_set(X509_get_serialNumber(cert), id + 1));
    CHECK(X509_gmtime_adj(X509_getm_notBefore(cert), -60));
    CHECK(X509_gmtime_adj(X509_getm_notAfter(cert), 3600));
    X509_NAME *subject = X509_get_subject_name(cert);
    CHECK(X509_NAME_add_entry_by_txt(subject, "CN", MBSTRING_ASC,
          (const unsigned char *)names[id], -1, -1, 0));
    CHECK(X509_set_issuer_name(cert, ca ? X509_get_subject_name(ca) : subject));
    extension(cert, NID_basic_constraints, ca ? "critical,CA:FALSE" : "critical,CA:TRUE");
    extension(cert, NID_key_usage, ca ? "critical,digitalSignature" : "critical,keyCertSign");
    if (ca) {
        extension(cert, NID_ext_key_usage, id == 1 ? "clientAuth" : "serverAuth");
        extension(cert, NID_subject_alt_name, id == 1 ? "DNS:client.invalid" : "DNS:server.invalid");
    }
    CHECK(X509_sign(cert, issuer, EVP_sha256()) > 0);
    return cert;
}

static SSL_CTX *peer(int id, X509 *ca, EVP_PKEY *issuer) {
    SSL_CTX *ctx = SSL_CTX_new(TLS_method());
    EVP_PKEY *key = EVP_PKEY_Q_keygen(NULL, NULL, "EC", "P-256");
    CHECK(ctx && key);
    X509 *cert = certificate(key, id, ca, issuer);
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

static double handshake(SSL_CTX **ctx) {
    SSL *ends[2] = {SSL_new(ctx[0]), SSL_new(ctx[1])};
    BIO *pipes[2];
    CHECK(ends[0] && ends[1] && BIO_new_bio_pair(&pipes[0], 0, &pipes[1], 0));
    for (int i = 0; i < 2; i++) {
        SSL_set_bio(ends[i], pipes[i], pipes[i]);
        CHECK(SSL_set1_host(ends[i], i ? "client.invalid" : "server.invalid"));
    }
    SSL_set_connect_state(ends[0]);
    SSL_set_accept_state(ends[1]);
    double start = now_us();
    for (int round = 0; round < 32; round++) {
        for (int i = 0; i < 2; i++) {
            if (SSL_is_init_finished(ends[i])) continue;
            int rc = SSL_do_handshake(ends[i]);
            if (rc != 1) {
                int error = SSL_get_error(ends[i], rc);
                CHECK(error == SSL_ERROR_WANT_READ || error == SSL_ERROR_WANT_WRITE);
            }
        }
        if (SSL_is_init_finished(ends[0]) && SSL_is_init_finished(ends[1])) break;
    }
    double elapsed = now_us() - start;
    for (int i = 0; i < 2; i++) {
        SSL *s = ends[i];
        CHECK(SSL_is_init_finished(s) && !SSL_session_reused(s) && SSL_version(s) == TLS1_3_VERSION);
        CHECK(SSL_get0_peer_certificate(s) && SSL_get_verify_result(s) == X509_V_OK);
        CHECK(SSL_get0_group_name(s) && strcmp(SSL_get0_group_name(s), "X25519MLKEM768") == 0);
        size_t bytes = (size_t)BIO_number_written(pipes[i]);
        CHECK(bytes && bytes < 262144);
        if (bytes > sent[i]) sent[i] = bytes;
    }
    CHECK(sent[0] + sent[1] <= 262144);
    SSL_free(ends[0]);
    SSL_free(ends[1]);
    return elapsed;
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
        X509 *ca = certificate(issuer, 0, NULL, issuer);
        ctx[0] = peer(1, ca, issuer);
        ctx[1] = peer(2, ca, issuer);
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
        if (tls) elapsed = handshake(ctx);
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

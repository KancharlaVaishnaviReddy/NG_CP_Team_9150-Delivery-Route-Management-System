package com.routely.api;

import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class LegacyPasswordCompatibilityTest {
    private static final String PASSLIB_BCRYPT_SHA256_V2 =
            "$bcrypt-sha256$v=2,t=2b,r=12$s1ORVRJlZ5zVH45DbJuohO$qcgKostI90OpMQM71dDFxnr/z934FsO";

    @Test
    void verifiesExistingPasslibHashes() {
        BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
        assertTrue(ApiSupport.passwordMatches("legacy-test-password-123", PASSLIB_BCRYPT_SHA256_V2, encoder));
        assertFalse(ApiSupport.passwordMatches("not-the-password", PASSLIB_BCRYPT_SHA256_V2, encoder));
    }
}

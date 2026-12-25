package com.utsav.clubfund.user;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

public interface UserAccountRepository extends JpaRepository<UserAccount, UUID> {
    Optional<UserAccount> findByPhoneE164(String phoneE164);
    java.util.List<UserAccount> findByStatusOrderByCreatedAtAsc(MemberStatus status);
    boolean existsByPhoneE164(String phoneE164);

    @Query(value = """
        SELECT DISTINCT p.code FROM user_roles ur
        JOIN role_permissions rp ON rp.role_id = ur.role_id
        JOIN permissions p ON p.id = rp.permission_id
        WHERE ur.user_id = :userId AND ur.revoked_at IS NULL
        UNION
        SELECT DISTINCT p.code FROM user_permission_grants g
        JOIN permissions p ON p.id = g.permission_id
        WHERE g.user_id = :userId AND g.revoked_at IS NULL
        """, nativeQuery = true)
    Set<String> findPermissionCodes(@Param("userId") UUID userId);

    @Query(value = """
        SELECT DISTINCT p.code FROM user_roles ur
        JOIN role_permissions rp ON rp.role_id = ur.role_id
        JOIN permissions p ON p.id = rp.permission_id
        JOIN roles r ON r.id = ur.role_id
        WHERE ur.user_id = :userId AND ur.revoked_at IS NULL
          AND r.code IN ('SUPER_ADMIN', 'COMMITTEE')
        UNION
        SELECT DISTINCT p.code FROM festival_user_roles fur
        JOIN role_permissions rp ON rp.role_id = fur.role_id
        JOIN permissions p ON p.id = rp.permission_id
        WHERE fur.user_id = :userId AND fur.festival_id = :festivalId AND fur.revoked_at IS NULL
          AND p.code NOT IN ('ADMIN_PANEL_ACCESS','USER_CREATE','TOKEN_REVOKE','ROLE_PERMISSION_EDIT','SYSTEM_CONFIG',
            'AUDIT_EXPORT','BACKUP_VIEW','MEMBERSHIP_REVIEW','MEMBER_MANAGE','ROLE_ASSIGN','PASSWORD_RESET',
            'ACCOUNT_UNLOCK','FESTIVAL_MANAGE','AUDIT_VIEW','ACCOUNT_MANAGE','EXPENSE_CATEGORY_MANAGE',
            'DONOR_EDIT_DETAILS','DONOR_RENAME','DONOR_MERGE')
        """, nativeQuery = true)
    Set<String> findPermissionCodesForFestival(@Param("userId") UUID userId, @Param("festivalId") UUID festivalId);

    @Query(value = "SELECT r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = :userId AND ur.revoked_at IS NULL ORDER BY r.code", nativeQuery = true)
    List<String> findRoleCodes(@Param("userId") UUID userId);

    @Query(value = """
        SELECT 'FESTIVAL_' || r.code FROM festival_user_roles fur
        JOIN roles r ON r.id = fur.role_id
        WHERE fur.user_id = :userId AND fur.festival_id = :festivalId AND fur.revoked_at IS NULL
        ORDER BY r.code
        """, nativeQuery = true)
    List<String> findFestivalRoleCodes(@Param("userId") UUID userId, @Param("festivalId") UUID festivalId);

    @Query(value = """
        SELECT EXISTS(SELECT 1 FROM festival_user_roles
        WHERE user_id = :userId AND festival_id = :festivalId AND revoked_at IS NULL)
        """, nativeQuery = true)
    boolean hasFestivalRole(@Param("userId") UUID userId, @Param("festivalId") UUID festivalId);

    @Query(value = """
        SELECT EXISTS(SELECT 1 FROM festival_user_roles fur
        JOIN festivals f ON f.id = fur.festival_id
        WHERE fur.user_id = :userId AND fur.festival_id = :festivalId AND fur.revoked_at IS NULL)
        """, nativeQuery = true)
    boolean hasAccessibleFestival(@Param("userId") UUID userId, @Param("festivalId") UUID festivalId);

    @Query(value = "SELECT COUNT(*) FROM users WHERE status = 'ACTIVE'", nativeQuery = true)
    long countActiveUsers();

    @Query(value = "SELECT COUNT(*) FROM users u JOIN user_roles ur ON ur.user_id = u.id JOIN roles r ON r.id = ur.role_id WHERE u.status = 'ACTIVE' AND ur.revoked_at IS NULL AND r.code = :role", nativeQuery = true)
    long countActiveRole(@Param("role") String role);

    @Query(value = "SELECT COUNT(*) FROM users WHERE status = 'PENDING_APPROVAL'", nativeQuery = true)
    long countPendingMemberships();

    @Query(value = "SELECT COUNT(*) FROM users WHERE locked_until > now()", nativeQuery = true)
    long countLockedAccounts();
}

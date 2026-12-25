DELETE FROM role_permissions rp
USING roles r, permissions p
WHERE rp.role_id = r.id
  AND rp.permission_id = p.id
  AND r.code = 'MEMBER'
  AND p.code = 'EXPENSE_REQUEST';

UPDATE user_permission_grants g
SET revoked_at = now()
FROM user_roles ur, roles r, permissions p
WHERE ur.user_id = g.user_id
  AND ur.role_id = r.id
  AND ur.revoked_at IS NULL
  AND r.code = 'MEMBER'
  AND g.permission_id = p.id
  AND p.code = 'EXPENSE_REQUEST'
  AND g.revoked_at IS NULL;

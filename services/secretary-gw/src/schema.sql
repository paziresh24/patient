-- Database `secretary_access` on CNPG cluster cfdb2 (namespace amirhossein-beigi, mobin), owner role `app`.
-- Applied by hand on 2026-10-29. Only the secretary-gw service reads and writes it (role secretary_gw, see role.sql).
CREATE TABLE secretary_access (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  secretary_cell     text        NOT NULL,
  secretary_user_id  bigint,
  doctor_user_id     bigint      NOT NULL,
  scopes             text[]      NOT NULL DEFAULT ARRAY['appointments','schedule','vacation'],
  status             text        NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','active','revoked')),
  invited_by         bigint      NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  accepted_at        timestamptz,
  revoked_at         timestamptz,
  revoked_by         bigint,
  expires_at         timestamptz,
  CONSTRAINT secretary_scopes_known CHECK (scopes <@ ARRAY['appointments','schedule','vacation']::text[])
);
CREATE UNIQUE INDEX secretary_access_live_pair ON secretary_access (secretary_cell, doctor_user_id) WHERE status <> 'revoked';
CREATE INDEX secretary_access_by_secretary ON secretary_access (secretary_user_id) WHERE status = 'active';
CREATE INDEX secretary_access_by_doctor ON secretary_access (doctor_user_id);
CREATE TABLE secretary_audit (
  id                 bigserial PRIMARY KEY,
  at                 timestamptz NOT NULL DEFAULT now(),
  secretary_user_id  bigint      NOT NULL,
  doctor_user_id     bigint      NOT NULL,
  method             text        NOT NULL,
  path               text        NOT NULL,
  status             integer,
  allowed            boolean     NOT NULL
);
CREATE INDEX secretary_audit_by_doctor ON secretary_audit (doctor_user_id, at DESC);
CREATE INDEX secretary_audit_by_secretary ON secretary_audit (secretary_user_id, at DESC);

-- Adds the employee-information fields collected from hired candidates.
-- Re-running this script is safe.

ALTER TABLE rms.candidates
    ADD COLUMN IF NOT EXISTS date_of_birth DATE NULL,
    ADD COLUMN IF NOT EXISTS blood_group TEXT NULL,
    ADD COLUMN IF NOT EXISTS employee_id TEXT NULL,
    ADD COLUMN IF NOT EXISTS laptop_serial_number TEXT NULL,
    ADD COLUMN IF NOT EXISTS emergency_contact_name TEXT NULL,
    ADD COLUMN IF NOT EXISTS emergency_contact_relationship TEXT NULL,
    ADD COLUMN IF NOT EXISTS emergency_contact_number TEXT NULL,
    ADD COLUMN IF NOT EXISTS bank_account_holder_name TEXT NULL,
    ADD COLUMN IF NOT EXISTS bank_name TEXT NULL,
    ADD COLUMN IF NOT EXISTS bank_branch_name TEXT NULL,
    ADD COLUMN IF NOT EXISTS bank_account_number TEXT NULL,
    ADD COLUMN IF NOT EXISTS bank_ifsc_code TEXT NULL,
    ADD COLUMN IF NOT EXISTS employee_signature TEXT NULL,
    ADD COLUMN IF NOT EXISTS employee_declaration_date DATE NULL,
    ADD COLUMN IF NOT EXISTS employee_information_confirmed BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_candidates_tenant_employee_id
    ON rms.candidates (tenant_id, upper(btrim(employee_id)))
    WHERE employee_id IS NOT NULL
      AND btrim(employee_id) <> ''
      AND is_deleted = FALSE;

COMMENT ON COLUMN rms.candidates.bank_account_number IS
    'Sensitive salary/reimbursement account number; expose only through authorized candidate endpoints.';
COMMENT ON COLUMN rms.candidates.employee_signature IS
    'Employee name or typed signature recorded with the declaration.';

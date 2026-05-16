-- ============================================================
-- VERITAS SYSTEM — Core Results Management Database Schema
-- Database: PostgreSQL 15+
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- ── Enums ─────────────────────────────────────────────────────
CREATE TYPE result_status AS ENUM (
  'draft', 'submitted', 'approved', 'rejected', 'locked'
);

CREATE TYPE grade_letter AS ENUM (
  'A+','A','A-','B+','B','B-','C+','C','C-','D','E','F','AB','MC'
);

CREATE TYPE academic_year_type AS ENUM ('1','2','3','4');
CREATE TYPE semester_type      AS ENUM ('1','2');
CREATE TYPE approval_action    AS ENUM (
  'submitted','approved','rejected','locked','unlocked','correction_requested'
);

-- ── departments ───────────────────────────────────────────────
CREATE TABLE departments (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  code       VARCHAR(10) NOT NULL UNIQUE,
  name       VARCHAR(100) NOT NULL,
  faculty    VARCHAR(100) NOT NULL DEFAULT 'Faculty of Engineering',
  is_active  BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── students ──────────────────────────────────────────────────
-- Mirrors auth-service MongoDB users (auth_user_id = MongoDB _id)
CREATE TABLE students (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id    TEXT        NOT NULL UNIQUE,
  registration_no VARCHAR(20) NOT NULL UNIQUE,
  full_name       VARCHAR(100) NOT NULL,
  email           VARCHAR(150) NOT NULL,
  department_id   UUID        REFERENCES departments(id) ON DELETE SET NULL,
  academic_year   academic_year_type,
  current_semester semester_type,
  intake_year     SMALLINT    CHECK (intake_year BETWEEN 2000 AND 2099),
  is_active       BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_students_auth_user_id  ON students(auth_user_id);
CREATE INDEX idx_students_reg_no        ON students(registration_no);
CREATE INDEX idx_students_department    ON students(department_id);
CREATE INDEX idx_students_name_trgm     ON students USING GIN (full_name gin_trgm_ops);

-- ── modules ───────────────────────────────────────────────────
CREATE TABLE modules (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  code          VARCHAR(15) NOT NULL UNIQUE,
  name          VARCHAR(150) NOT NULL,
  department_id UUID        REFERENCES departments(id) ON DELETE SET NULL,
  credits       SMALLINT    NOT NULL CHECK (credits BETWEEN 1 AND 6),
  academic_year academic_year_type NOT NULL,
  semester      semester_type NOT NULL,
  is_active     BOOLEAN     NOT NULL DEFAULT TRUE,
  description   TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_modules_code       ON modules(code);
CREATE INDEX idx_modules_department ON modules(department_id);
CREATE INDEX idx_modules_year_sem   ON modules(academic_year, semester);

-- ── module_enrollments ────────────────────────────────────────
CREATE TABLE module_enrollments (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id    UUID        NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  module_id     UUID        NOT NULL REFERENCES modules(id)  ON DELETE CASCADE,
  academic_year academic_year_type NOT NULL,
  semester      semester_type NOT NULL,
  exam_year     SMALLINT    NOT NULL,
  is_active     BOOLEAN     NOT NULL DEFAULT TRUE,
  enrolled_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, module_id, academic_year, semester, exam_year)
);

CREATE INDEX idx_enrollments_student ON module_enrollments(student_id);
CREATE INDEX idx_enrollments_module  ON module_enrollments(module_id);

-- ── lecturer_module_assignments ───────────────────────────────
CREATE TABLE lecturer_module_assignments (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  lecturer_id   TEXT        NOT NULL,
  lecturer_name VARCHAR(100),
  module_id     UUID        NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  academic_year academic_year_type NOT NULL,
  semester      semester_type NOT NULL,
  exam_year     SMALLINT    NOT NULL,
  is_active     BOOLEAN     NOT NULL DEFAULT TRUE,
  assigned_by   TEXT        NOT NULL,
  assigned_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (lecturer_id, module_id, academic_year, semester, exam_year)
);

CREATE INDEX idx_lma_lecturer ON lecturer_module_assignments(lecturer_id);
CREATE INDEX idx_lma_module   ON lecturer_module_assignments(module_id);

-- ── result_batches ────────────────────────────────────────────
-- One batch = one module + exam session. Lifecycle: draft→submitted→approved→locked
CREATE TABLE result_batches (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id         UUID        NOT NULL REFERENCES modules(id) ON DELETE RESTRICT,
  academic_year     academic_year_type NOT NULL,
  semester          semester_type NOT NULL,
  exam_year         SMALLINT    NOT NULL CHECK (exam_year BETWEEN 2000 AND 2099),
  exam_session      VARCHAR(20) NOT NULL DEFAULT 'Regular',
  status            result_status NOT NULL DEFAULT 'draft',
  submitted_by      TEXT        NOT NULL,
  submitted_by_name VARCHAR(100),
  submitted_at      TIMESTAMPTZ,
  approved_by       TEXT,
  approved_by_name  VARCHAR(100),
  approved_at       TIMESTAMPTZ,
  locked_at         TIMESTAMPTZ,
  notes             TEXT,
  rejection_reason  TEXT,
  is_deleted        BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (module_id, academic_year, semester, exam_year, exam_session)
);

CREATE INDEX idx_batches_module   ON result_batches(module_id);
CREATE INDEX idx_batches_status   ON result_batches(status);
CREATE INDEX idx_batches_actor    ON result_batches(submitted_by);
CREATE INDEX idx_batches_year_sem ON result_batches(exam_year, semester);

-- ── results ───────────────────────────────────────────────────
CREATE TABLE results (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id       UUID        NOT NULL REFERENCES result_batches(id) ON DELETE RESTRICT,
  student_id     UUID        NOT NULL REFERENCES students(id)       ON DELETE RESTRICT,
  ca_marks       NUMERIC(5,2) CHECK (ca_marks    BETWEEN 0 AND 100),
  mid_marks      NUMERIC(5,2) CHECK (mid_marks   BETWEEN 0 AND 100),
  final_marks    NUMERIC(5,2) CHECK (final_marks BETWEEN 0 AND 100),
  total_marks    NUMERIC(5,2) CHECK (total_marks BETWEEN 0 AND 100),
  grade          grade_letter,
  grade_point    NUMERIC(3,2) CHECK (grade_point BETWEEN 0 AND 4.0),
  is_absent      BOOLEAN     NOT NULL DEFAULT FALSE,
  is_medical     BOOLEAN     NOT NULL DEFAULT FALSE,
  attempt_number SMALLINT    NOT NULL DEFAULT 1 CHECK (attempt_number >= 1),
  remarks        VARCHAR(255),
  entered_by     TEXT        NOT NULL,
  entered_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_deleted     BOOLEAN     NOT NULL DEFAULT FALSE,
  UNIQUE (batch_id, student_id)
);

CREATE INDEX idx_results_batch          ON results(batch_id);
CREATE INDEX idx_results_student        ON results(student_id);
CREATE INDEX idx_results_grade          ON results(grade);
CREATE INDEX idx_results_student_batch  ON results(student_id, batch_id);

-- ── result_audit_log ──────────────────────────────────────────
-- Immutable — never update or delete rows here
CREATE TABLE result_audit_log (
  id          BIGSERIAL   PRIMARY KEY,
  entity_type VARCHAR(30) NOT NULL,
  entity_id   UUID        NOT NULL,
  action      approval_action NOT NULL,
  actor_id    TEXT        NOT NULL,
  actor_name  VARCHAR(100),
  actor_role  VARCHAR(30),
  old_value   JSONB,
  new_value   JSONB,
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_entity  ON result_audit_log(entity_type, entity_id);
CREATE INDEX idx_audit_actor   ON result_audit_log(actor_id);
CREATE INDEX idx_audit_created ON result_audit_log(created_at DESC);

-- ── updated_at trigger ────────────────────────────────────────
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['departments','students','modules','result_batches','results'] LOOP
    EXECUTE format(
      'CREATE TRIGGER trg_%s_updated_at BEFORE UPDATE ON %s FOR EACH ROW EXECUTE FUNCTION set_updated_at()',
      tbl, tbl
    );
  END LOOP;
END; $$;

-- ── Grade calculation function ─────────────────────────────────
CREATE OR REPLACE FUNCTION calculate_grade(total NUMERIC)
RETURNS TABLE(grade grade_letter, grade_point NUMERIC) AS $$
BEGIN
  RETURN QUERY SELECT
    CASE
      WHEN total >= 85 THEN 'A+'::grade_letter WHEN total >= 80 THEN 'A'::grade_letter
      WHEN total >= 75 THEN 'A-'::grade_letter WHEN total >= 70 THEN 'B+'::grade_letter
      WHEN total >= 65 THEN 'B'::grade_letter  WHEN total >= 60 THEN 'B-'::grade_letter
      WHEN total >= 55 THEN 'C+'::grade_letter WHEN total >= 50 THEN 'C'::grade_letter
      WHEN total >= 45 THEN 'C-'::grade_letter WHEN total >= 40 THEN 'D'::grade_letter
      ELSE 'F'::grade_letter
    END,
    CASE
      WHEN total >= 85 THEN 4.0 WHEN total >= 80 THEN 4.0 WHEN total >= 75 THEN 3.7
      WHEN total >= 70 THEN 3.3 WHEN total >= 65 THEN 3.0 WHEN total >= 60 THEN 2.7
      WHEN total >= 55 THEN 2.3 WHEN total >= 50 THEN 2.0 WHEN total >= 45 THEN 1.7
      WHEN total >= 40 THEN 1.0 ELSE 0.0
    END;
END; $$ LANGUAGE plpgsql IMMUTABLE;

-- ── Seed data ─────────────────────────────────────────────────
INSERT INTO departments (code, name) VALUES
  ('EIE','Electrical and Information Engineering'),
  ('ME', 'Mechanical Engineering'),
  ('CE', 'Civil Engineering');

WITH dept AS (SELECT id FROM departments WHERE code = 'EIE')
INSERT INTO modules (code, name, department_id, credits, academic_year, semester) VALUES
  ('EE1102','Programming Fundamentals',               (SELECT id FROM dept),3,'1','1'),
  ('IS1402','Mathematical Fundamentals for Engineers',(SELECT id FROM dept),3,'1','1'),
  ('EE1301','Fundamentals of Electricity',            (SELECT id FROM dept),3,'1','1'),
  ('EE2201','Fundamentals of Electronics',            (SELECT id FROM dept),3,'2','1'),
  ('EE2202','Object Oriented Programming',            (SELECT id FROM dept),3,'2','2'),
  ('EE3302','Data Structures and Algorithms',         (SELECT id FROM dept),3,'3','1'),
  ('IS3301','Complex Analysis & Math Transforms',     (SELECT id FROM dept),3,'3','1'),
  ('EC3305','Signals and Systems',                    (SELECT id FROM dept),3,'3','1'),
  ('EE4202','Database Systems',                       (SELECT id FROM dept),3,'4','1'),
  ('EC4206','Software Testing and QA',                (SELECT id FROM dept),3,'4','2'),
  ('EC4307','Web Application Development',            (SELECT id FROM dept),3,'4','2'),
  ('EE5253','Machine Learning',                       (SELECT id FROM dept),3,'4','1'),
  ('EC6301','Artificial Intelligence',                (SELECT id FROM dept),3,'4','2'),
  ('EC7201','Information Security',                   (SELECT id FROM dept),3,'4','1'),
  ('EC7203','Advanced Artificial Intelligence',       (SELECT id FROM dept),3,'4','2');

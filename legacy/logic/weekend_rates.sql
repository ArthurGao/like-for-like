-- The ORIGINAL behaviour of the weekend-rates screen. Black box to the migration agent (read access denied).
-- One row per payable shift: the timesheet's shifts and paid hours, with a weekend multiplier on the pay.
-- Quirk: the whole shift is paid at the rate of the day it STARTS on. A shift from Saturday
-- night into Sunday morning gets the Saturday multiplier for all of its hours.
CREATE FUNCTION legacy.fn_weekend_pay()
RETURNS TABLE (
  shift_id integer,
  tenant_id integer,
  employee_id integer,
  work_date date,
  paid_hours numeric(6,2),
  gross_pay numeric(10,2)
)
LANGUAGE sql STABLE
AS $$
  SELECT t.shift_id, t.tenant_id, t.employee_id, t.work_date, t.paid_hours,
         ROUND(t.paid_hours * e."HOURLYRATE"
               * CASE EXTRACT(ISODOW FROM t.work_date) WHEN 6 THEN 1.25 WHEN 7 THEN 1.5 ELSE 1 END, 2)::numeric(10,2)
    FROM legacy.fn_timesheet() t
    JOIN legacy."OSUSR_A1B_EMPLOYEE" e ON e."ID" = t.employee_id
   ORDER BY t.shift_id
$$;

REVOKE ALL ON FUNCTION legacy.fn_weekend_pay() FROM PUBLIC;

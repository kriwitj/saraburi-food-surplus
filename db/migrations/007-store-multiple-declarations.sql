DROP INDEX store_ready_day;
CREATE INDEX store_ready_day ON store_declarations(branch_id,declared_on,created_at,id)
  WHERE status='READY_FOR_PICKUP';

ALTER TABLE branch_staffs ADD COLUMN sort_order integer NOT NULL DEFAULT 0;
WITH ordered AS (
  SELECT id, row_number() OVER (PARTITION BY branch_id ORDER BY is_active DESC, staff_name, id) AS position
  FROM branch_staffs
)
UPDATE branch_staffs s SET sort_order=ordered.position FROM ordered WHERE s.id=ordered.id;
CREATE UNIQUE INDEX branch_staff_order ON branch_staffs(branch_id,sort_order);

ALTER TABLE store_declarations ADD COLUMN staff_name_snapshot varchar(150),
  ADD COLUMN revision integer NOT NULL DEFAULT 1;
UPDATE store_declarations d SET staff_name_snapshot=s.staff_name FROM branch_staffs s WHERE d.staff_id=s.id;
ALTER TABLE store_declarations ALTER COLUMN staff_name_snapshot SET NOT NULL;

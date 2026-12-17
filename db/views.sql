-- Saraburi Food Surplus - Reporting & Stock Summary SQL Views

CREATE OR REPLACE VIEW v_provincial_delivery_report AS
SELECT
    d.id AS delivery_id,
    d.delivery_code,
    d.delivery_date,
    dist.id AS district_id,
    dist.name_th AS district_name,
    b.id AS branch_id,
    b.branch_code,
    b.branch_name,
    COALESCE(SUM(di.total_weight_grams) FILTER (WHERE di.category_id = 1), 0)::INTEGER AS dairy_grams,
    COALESCE(SUM(di.total_weight_grams) FILTER (WHERE di.category_id = 2), 0)::INTEGER AS bakery_grams,
    COALESCE(SUM(di.total_weight_grams) FILTER (WHERE di.category_id = 3), 0)::INTEGER AS beverage_grams,
    COALESCE(SUM(di.total_weight_grams) FILTER (WHERE di.category_id = 4), 0)::INTEGER AS meat_grams,
    COALESCE(SUM(di.total_weight_grams) FILTER (WHERE di.category_id = 5), 0)::INTEGER AS produce_grams,
    COALESCE(SUM(di.total_weight_grams) FILTER (WHERE di.category_id = 6), 0)::INTEGER AS other_grams,
    COALESCE(SUM(di.total_weight_grams) FILTER (WHERE di.category_id = 7), 0)::INTEGER AS coffee_grams,
    SUM(di.quantity_pcs)::INTEGER AS total_pieces,
    SUM(di.total_weight_grams)::INTEGER AS total_weight_grams,
    ROUND(SUM(di.total_weight_grams) / 1000.0, 2)::NUMERIC(10, 2) AS total_weight_kg,
    ROUND((SUM(di.total_weight_grams) / 1000.0) * 1.9, 2)::NUMERIC(10, 2) AS co2_saved_kg,
    STRING_AGG(DISTINCT (rec.full_name || ' (' || rec.network_affiliation || ')'), ', ') AS receiver_names,
    deliv.full_name || ' (' || deliv.network_affiliation || ')' AS deliverer_name,
    d.vulnerable_people_count,
    d.households_count,
    d.community_name_snapshot AS community_name,
    COALESCE(d.note, 'ส่งมอบเรียบร้อย ผ่านเกณฑ์ Food Safety') AS note,
    d.delivered_at
FROM deliveries d
JOIN districts dist ON dist.id = d.district_id
JOIN users deliv ON deliv.id = d.deliverer_id
JOIN delivery_items di ON di.delivery_id = d.id
JOIN branches b ON b.id = di.branch_id
JOIN users rec ON rec.id = di.origin_receiver_id
GROUP BY
    d.id, d.delivery_code, d.delivery_date, dist.id, dist.name_th,
    b.id, b.branch_code, b.branch_name, deliv.full_name, deliv.network_affiliation,
    d.vulnerable_people_count, d.households_count, d.community_name_snapshot, d.note, d.delivered_at;

CREATE OR REPLACE VIEW v_user_stock_summary AS
SELECT
    s.holder_user_id,
    COUNT(*)::INTEGER AS item_rows,
    COALESCE(SUM(s.quantity_pcs), 0)::INTEGER AS total_pieces,
    COALESCE(SUM(s.total_weight_grams), 0)::INTEGER AS total_weight_grams,
    ROUND(COALESCE(SUM(s.total_weight_grams), 0) / 1000.0, 2)::NUMERIC(10, 2) AS total_weight_kg,
    ROUND((COALESCE(SUM(s.total_weight_grams), 0) / 1000.0) * 1.9, 2)::NUMERIC(10, 2) AS co2_saved_kg
FROM user_stock_items s
WHERE s.status = 'IN_STOCK'
GROUP BY s.holder_user_id;

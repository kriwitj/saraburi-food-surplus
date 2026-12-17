-- Unknown coordinates remain NULL; never substitute district centres or 0,0.
ALTER TABLE branches
  ADD COLUMN latitude DOUBLE PRECISION,
  ADD COLUMN longitude DOUBLE PRECISION,
  ADD COLUMN google_maps_url VARCHAR(2048),
  ADD CONSTRAINT branches_latitude_range CHECK (latitude BETWEEN -90 AND 90),
  ADD CONSTRAINT branches_longitude_range CHECK (longitude BETWEEN -180 AND 180),
  ADD CONSTRAINT branches_coordinates_pair CHECK ((latitude IS NULL) = (longitude IS NULL)),
  ADD CONSTRAINT branches_maps_https CHECK (google_maps_url IS NULL OR google_maps_url ~ '^https://');

-- Supports active/district coordinate lookup and bounding-box prefilters.
-- A B-tree does not accelerate a Haversine ORDER BY; 109 branches need no PostGIS.
CREATE INDEX idx_branches_active_coordinates ON branches (district_id, latitude, longitude)
  WHERE is_active AND latitude IS NOT NULL AND longitude IS NOT NULL;

CREATE FUNCTION branch_distance_km(lat1 DOUBLE PRECISION, lon1 DOUBLE PRECISION,
                                   lat2 DOUBLE PRECISION, lon2 DOUBLE PRECISION)
RETURNS DOUBLE PRECISION LANGUAGE SQL IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT 6371.0088 * 2 * asin(sqrt(least(1.0, greatest(0.0,
    power(sin(radians(lat2 - lat1) / 2), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lon2 - lon1) / 2), 2)
  ))));
$$;

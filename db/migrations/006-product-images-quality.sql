CREATE TABLE product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users(id),
  data bytea NOT NULL CHECK (octet_length(data) BETWEEN 1 AND 10485760),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE products ADD COLUMN image_id uuid REFERENCES product_images(id);
CREATE INDEX products_image_idx ON products(image_id) WHERE image_id IS NOT NULL;

-- NULL distinguishes historical rows and visits with no goods.
ALTER TABLE pickup_batches ADD COLUMN quality_acknowledged boolean;

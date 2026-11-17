CREATE TABLE IF NOT EXISTS card_catalog (
  catalog_id BIGSERIAL PRIMARY KEY,
  series_id BIGINT NOT NULL
    REFERENCES card_series(series_id) ON DELETE RESTRICT,
  character_name VARCHAR(100) NOT NULL,
  rarity VARCHAR(5) NOT NULL,
  outfit_name VARCHAR(100) NOT NULL,
  part VARCHAR(50) NOT NULL,
  image_url VARCHAR(500)
);

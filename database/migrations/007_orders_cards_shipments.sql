-- Minimal persisted order/draw/card lineage required by admin shipping.
-- Existing order and draw-result screens may be migrated to these tables incrementally.

CREATE TABLE IF NOT EXISTS orders (
  order_id BIGSERIAL PRIMARY KEY,
  member_id BIGINT NOT NULL REFERENCES members(member_id) ON DELETE RESTRICT,
  batch_id BIGINT NOT NULL REFERENCES draw_batches(batch_id) ON DELETE RESTRICT,
  draw_cnt INTEGER NOT NULL CHECK (draw_cnt > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'Pending_Draw'
    CHECK (status IN ('Pending_Draw', 'Drawing', 'Completed')),
  unit_price_snapshot INTEGER NOT NULL CHECK (unit_price_snapshot >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  total_price INTEGER NOT NULL CHECK (total_price >= 0)
);

CREATE INDEX IF NOT EXISTS idx_orders_member ON orders(member_id, order_id DESC);
CREATE INDEX IF NOT EXISTS idx_orders_batch ON orders(batch_id);

CREATE TABLE IF NOT EXISTS draw_results (
  result_id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES orders(order_id) ON DELETE RESTRICT,
  drawn_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  published_at TIMESTAMPTZ,
  status VARCHAR(20) NOT NULL DEFAULT 'Published'
    CHECK (status IN ('Draft', 'Published'))
);

CREATE INDEX IF NOT EXISTS idx_draw_results_order ON draw_results(order_id, result_id);

CREATE TABLE IF NOT EXISTS card_instances (
  instance_id BIGSERIAL PRIMARY KEY,
  catalog_id BIGINT NOT NULL REFERENCES card_catalog(catalog_id) ON DELETE RESTRICT,
  result_id BIGINT NOT NULL REFERENCES draw_results(result_id) ON DELETE RESTRICT,
  current_owner_id BIGINT NOT NULL REFERENCES members(member_id) ON DELETE RESTRICT,
  original_owner_id BIGINT NOT NULL REFERENCES members(member_id) ON DELETE RESTRICT,
  exchange_status VARCHAR(20) NOT NULL DEFAULT 'Available'
    CHECK (exchange_status IN ('Available', 'Locked', 'Exchanged')),
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_card_instances_owner_status
  ON card_instances(current_owner_id, exchange_status, instance_id);
CREATE INDEX IF NOT EXISTS idx_card_instances_result ON card_instances(result_id);

CREATE TABLE IF NOT EXISTS shipments (
  shipment_id BIGSERIAL PRIMARY KEY,
  member_id BIGINT NOT NULL REFERENCES members(member_id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  shipped_at TIMESTAMPTZ,
  status VARCHAR(20) NOT NULL DEFAULT 'Pending'
    CHECK (status IN ('Pending', 'Shipped', 'Cancelled')),
  cancelled_at TIMESTAMPTZ,
  cancellation_reason VARCHAR(500),
  international_shipping_fee INTEGER NOT NULL CHECK (international_shipping_fee >= 0),
  created_by_admin_id BIGINT NOT NULL REFERENCES members(member_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_shipments_member_created
  ON shipments(member_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shipments_status_created
  ON shipments(status, created_at DESC);

CREATE TABLE IF NOT EXISTS shipment_items (
  shipment_id BIGINT NOT NULL REFERENCES shipments(shipment_id) ON DELETE RESTRICT,
  card_instance_id BIGINT NOT NULL REFERENCES card_instances(instance_id) ON DELETE RESTRICT,
  PRIMARY KEY (shipment_id, card_instance_id)
);

CREATE INDEX IF NOT EXISTS idx_shipment_items_card ON shipment_items(card_instance_id);
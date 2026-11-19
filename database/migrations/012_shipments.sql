BEGIN;

CREATE INDEX IF NOT EXISTS idx_card_instances_owner_status
  ON card_instances(current_owner_id, exchange_status, instance_id);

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

COMMIT;

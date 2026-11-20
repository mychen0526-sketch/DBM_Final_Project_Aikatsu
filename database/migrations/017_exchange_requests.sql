BEGIN;
CREATE TABLE IF NOT EXISTS exchange_requests (
 request_id BIGSERIAL PRIMARY KEY,
 initiator_id BIGINT NOT NULL REFERENCES members(member_id) ON DELETE RESTRICT,
 recipient_id BIGINT NOT NULL REFERENCES members(member_id) ON DELETE RESTRICT,
 submission_key UUID NOT NULL, request_hash VARCHAR(64) NOT NULL,
 source_post_id BIGINT REFERENCES exchange_posts(post_id) ON DELETE SET NULL,
 source_post_title VARCHAR(200),
 status VARCHAR(25) NOT NULL DEFAULT 'Pending_Recipient'
 CHECK (status IN ('Pending_Recipient','Pending_Initiator','Pending_Admin','Renegotiating','Approved','Rejected','Cancelled','Expired')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 reply_deadline_at TIMESTAMPTZ NOT NULL, approved_at TIMESTAMPTZ, rejected_at TIMESTAMPTZ,
 rejection_reason VARCHAR(500), reviewed_by_admin_id BIGINT REFERENCES members(member_id) ON DELETE SET NULL,
 CHECK (initiator_id <> recipient_id), UNIQUE(initiator_id,submission_key)
);
CREATE TABLE IF NOT EXISTS exchange_request_items (
 request_id BIGINT NOT NULL REFERENCES exchange_requests(request_id) ON DELETE CASCADE,
 card_instance_id BIGINT NOT NULL REFERENCES card_instances(instance_id) ON DELETE RESTRICT,
 PRIMARY KEY(request_id,card_instance_id)
);
CREATE INDEX IF NOT EXISTS idx_exchange_request_initiator ON exchange_requests(initiator_id,created_at DESC,request_id DESC);
CREATE INDEX IF NOT EXISTS idx_exchange_request_recipient ON exchange_requests(recipient_id,created_at DESC,request_id DESC);
CREATE INDEX IF NOT EXISTS idx_exchange_request_deadline ON exchange_requests(reply_deadline_at,request_id)
 WHERE status IN ('Pending_Recipient','Pending_Initiator','Pending_Admin','Renegotiating');
CREATE INDEX IF NOT EXISTS idx_exchange_request_card ON exchange_request_items(card_instance_id,request_id);
COMMIT;

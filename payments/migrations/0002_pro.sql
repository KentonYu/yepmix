-- No plaintext recovery credentials, file data or customer email.
CREATE TABLE pro_subscriptions (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders(id),
  customer TEXT NOT NULL,
  recovery TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL,
  paid_until INTEGER NOT NULL,
  payment TEXT NOT NULL,
  receipt TEXT,
  checked INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE pro_devices (
  owner TEXT PRIMARY KEY,
  subscription TEXT NOT NULL REFERENCES pro_subscriptions(id)
);
CREATE INDEX pro_by_subscription ON pro_devices(subscription);

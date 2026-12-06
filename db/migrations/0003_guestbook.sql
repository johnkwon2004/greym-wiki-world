-- 로비 방명록
CREATE TABLE IF NOT EXISTS guestbook (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  visitor_id  uuid REFERENCES visitors(id) ON DELETE SET NULL,
  nickname    text NOT NULL CHECK (char_length(nickname) BETWEEN 2 AND 12),
  message     text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 200),
  ip_hash     text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  hidden      boolean NOT NULL DEFAULT false        -- true 로 바꾸면 화면에서 숨김
);
CREATE INDEX IF NOT EXISTS guestbook_recent ON guestbook (created_at DESC) WHERE NOT hidden;
CREATE INDEX IF NOT EXISTS guestbook_visitor_time ON guestbook (visitor_id, created_at);
CREATE INDEX IF NOT EXISTS guestbook_ip_time ON guestbook (ip_hash, created_at);

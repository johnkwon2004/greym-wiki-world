-- 방문자와 방 방문 기록
CREATE TABLE IF NOT EXISTS visitors (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash    text NOT NULL UNIQUE,              -- 방문자 토큰의 SHA-256 (원본은 저장하지 않음)
  nickname      text NOT NULL CHECK (char_length(nickname) BETWEEN 2 AND 12),
  ip_hash       text NOT NULL,                     -- 소금 친 IP 해시(가입 남용 제한용)
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS visitors_ip_created ON visitors (ip_hash, created_at);

CREATE TABLE IF NOT EXISTS room_visits (
  visitor_id   uuid NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  room         text NOT NULL CHECK (room IN ('branding','design','marketing','content-video','seo-aeo-geo')),
  visit_count  integer NOT NULL DEFAULT 1 CHECK (visit_count > 0),
  first_at     timestamptz NOT NULL DEFAULT now(),
  last_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (visitor_id, room)
);

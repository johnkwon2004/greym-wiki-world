-- 읽은 문서와 도장(진행도)
CREATE TABLE IF NOT EXISTS doc_reads (
  visitor_id  uuid NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  doc_id      text NOT NULL CHECK (doc_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(doc_id) <= 80),
  read_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (visitor_id, doc_id)
);

CREATE TABLE IF NOT EXISTS stamps (
  visitor_id  uuid NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  room        text NOT NULL CHECK (room IN ('branding','design','marketing','content-video','seo-aeo-geo')),
  earned_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (visitor_id, room)
);

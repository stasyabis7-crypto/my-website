CREATE TABLE fridge_board (
  id TINYINT UNSIGNED PRIMARY KEY,
  revision BIGINT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB;

CREATE TABLE fridge_magnets (
  id VARCHAR(8) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  x DOUBLE NOT NULL,
  y DOUBLE NOT NULL,
  rotation DOUBLE NOT NULL,
  z BIGINT UNSIGNED NOT NULL,
  revision BIGINT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB;

INSERT INTO fridge_board (id, revision) VALUES (1, 0);
INSERT INTO fridge_magnets (id, x, y, rotation, z) VALUES
  ('a', 0.02, 0.41, -15, 0),
  ('d', 0.34, 0.3, 11, 1),
  ('e', 0.67, 0.45, -9, 2),
  ('g', 0.98, 0.16, 14, 3),
  ('i', 0.02, 0.85, -13, 4),
  ('m', 0.38, 0.65, 6, 5),
  ('k', 0.93, 0.68, -10, 6),
  ('n', 0.27, 0.99, 12, 7),
  ('s', 0.62, 0.94, -13, 8),
  ('t', 1, 1, 14, 9);

-- Penguin colony census: total, largest colony, and a status label per colony.

CREATE TABLE colonies (
    id    INTEGER PRIMARY KEY,
    name  TEXT    NOT NULL UNIQUE,
    birds INTEGER NOT NULL CHECK (birds >= 0)
);

INSERT INTO colonies (name, birds) VALUES
    ('Ross Point',  1240),
    ('Cape Ardent', 860),
    ('Shelf Rock',  2310),
    ('Little Floe', 95);

-- One line per colony, with a label.
SELECT
    name,
    birds,
    CASE
        WHEN birds >= 1000 THEN 'thriving'
        WHEN birds >= 200  THEN 'stable'
        ELSE 'fragile'
    END AS status
FROM colonies
ORDER BY birds DESC;

-- Total and largest colony.
SELECT
    (SELECT SUM(birds) FROM colonies) AS total,
    name AS largest,
    birds
FROM colonies
WHERE birds = (SELECT MAX(birds) FROM colonies);

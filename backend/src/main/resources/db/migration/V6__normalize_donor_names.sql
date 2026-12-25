UPDATE donors
SET name_normalized = lower(regexp_replace(
    regexp_replace(btrim(name), '[[:space:]]+', ' ', 'g'),
    '[[:punct:]]', '', 'g'));

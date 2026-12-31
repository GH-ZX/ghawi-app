-- A «swipe up» hint typed into the middle of Sero's invitation, under the
-- family's words, comes out. The page already shows where to go next.
-- char(65039) is the emoji's invisible second half, char(12644) the blank
-- letter that was used to push the hint to a line of its own.

UPDATE invite_data
SET value = json_set(value, '$.personalLine',
  rtrim(
    replace(replace(replace(json_extract(value, '$.personalLine'), 'إسحب للأعلى', ''), '⬆' || char(65039), ''), '⬆', ''),
    ' ' || char(10) || char(12644)))
WHERE invite = 'sero' AND key = 'config' AND json_extract(value, '$.personalLine') LIKE '%إسحب للأعلى%';

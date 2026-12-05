-- a page of questions keeps its answers and nothing else of its address, as the pages seen from now on do
-- (server/routes/api/beacon.post.ts)
UPDATE "events" SET "path" = split_part("path", '?', 1) || coalesce('?' || nullif(concat_ws('&',
	'device=' || substring("path" from '[?&]device=([^&]*)'),
	'root=' || substring("path" from '[?&]root=([^&]*)')), ''), '')
WHERE "path" LIKE '%?%';

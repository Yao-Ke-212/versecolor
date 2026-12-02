UPDATE poems p
SET mention_type = 'indirect',
    basis = '「' || p.color_sentence || '」一句未直接出现「' || c.name || '」二字，系据该色彩之意象与文化内涵作文学引申，归入文化解读。'
FROM colors c
WHERE p.color_id = c.id
  AND p.mention_type = 'direct'
  AND position(c.name in p.color_sentence) = 0
  AND coalesce(p.basis, '') = '';
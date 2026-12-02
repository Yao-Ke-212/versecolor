# data

这里是从原网站数据库导出的完整 CSV 备份，编码 UTF-8（无 BOM），首行为表头，字段用双引号包裹。

| 文件 | 行数 |
|---|---:|
| `alias_type.csv` | 7 |
| `author_alias.csv` | 1,385 |
| `color.csv` | 164 |
| `poem_sentence.csv` | 125,133 |
| `poem_sentence_color_rel.csv` | 224,630 |
| `tang_author.csv` | 2,544 |
| `tang_poem.csv` | 40,087 |
| `tang_poem_annotation.csv` | 40,087 |
| `tang_poem_volume.csv` | 900 |

导入顺序、psql 命令与 Supabase 后台操作见 [../docs/数据导入.md](../docs/数据导入.md)。

> 这些文件不参与前端构建，也不会被站点直接访问。

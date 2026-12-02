ALTER TABLE poem_sentence_color_rel 
  ADD CONSTRAINT poem_sentence_color_rel_color_id_fkey
    FOREIGN KEY(color_id)
    REFERENCES color (color_id);
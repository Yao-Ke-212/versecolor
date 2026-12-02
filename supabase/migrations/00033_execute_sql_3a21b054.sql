ALTER TABLE favorites 
  ADD CONSTRAINT favorites_poem_id_fkey
    FOREIGN KEY(poem_id)
    REFERENCES poem_sentence_color_rel (rel_id);
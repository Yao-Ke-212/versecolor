ALTER TABLE favorites 
  ADD CONSTRAINT favorites_color_id_fkey
    FOREIGN KEY(color_id)
    REFERENCES color (color_id);
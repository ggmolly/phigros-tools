import { Gallery, GalleryButton } from "../../src";
import { SONGS } from "../songs";

export default function RowsColumns() {
  return (
    <Gallery>
      {SONGS.map(([name, , id]) => (
        <li key={id}>
          <GalleryButton>
            <img src={`/covers/${id}.avif`} alt={name} />
          </GalleryButton>
        </li>
      ))}
    </Gallery>
  );
}

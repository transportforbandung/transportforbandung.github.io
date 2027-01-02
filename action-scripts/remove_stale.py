"""Shared by the convert-geojson-*.py scripts."""
import os
import shutil


def remove_stale(output_dir, current_names, extensions=None):
    """Delete outputs of routes that were renamed or removed from routes.json.

    With extensions, looks at files and compares their name without extension.
    Without, looks at the one-folder-per-route layout.
    """
    if not current_names:
        raise ValueError('No routes in routes.json, refusing to delete every output')

    removed = 0
    for entry in sorted(os.listdir(output_dir)):
        path = os.path.join(output_dir, entry)
        if extensions is None:
            if os.path.isdir(path) and entry not in current_names:
                shutil.rmtree(path)
                removed += 1
        else:
            stem, extension = os.path.splitext(entry)
            if os.path.isfile(path) and extension in extensions and stem not in current_names:
                os.remove(path)
                removed += 1
    print(f"Removed {removed} outdated item(s) from {output_dir}")

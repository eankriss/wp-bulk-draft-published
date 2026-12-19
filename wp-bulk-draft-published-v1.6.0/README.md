# WP Bulk Draft / Published v1.6.0

WordPress admin utility for changing Posts, Pages, and supported custom post types between **Published** and **Draft**.

## v1.6.0 changes

### Manual Selection — AJAX search and filtering

The Manual Selection tab no longer needs a page reload when using the normal UI.

AJAX is used for:

- Search while typing (350 ms debounce)
- Filter button
- Post type changes
- Status/direction changes
- Per-page changes
- Pagination
- Selected bulk status changes

Manual directions:

- **Published → move to Draft**
- **Draft → publish**

After a successful bulk change, the current search page is refreshed by AJAX so items that no longer belong to the selected source status disappear automatically.

A normal non-AJAX form fallback is still retained when `fetch()` is unavailable.

## CSV / XLSX workflow — both directions

Bulk Update From File now includes **WordPress status action**:

- **Published → move to Draft**
- **Draft → publish**

The chosen direction affects both preview and the final update.

For Published → Draft:

- only currently `publish` items are marked ready
- other statuses are shown as `NOT PUBLISHED`

For Draft → Published:

- only currently `draft` items are marked ready
- the current user must also have the post type's publish capability
- other statuses are shown as `NOT DRAFT`

CSV/XLSX matching still supports:

- Auto: ID → Slug → Preview URL → Exact Title
- Post ID
- Slug
- Preview URL
- Exact Title

The existing file-row filter (`No Content`, `Has Content`, etc.) remains separate from the WordPress status direction.

## Activity logging

Successful operations log either:

- `drafted`
- `published`

Skipped and failed changes are also logged with source status, resulting status, user, post/CPT, and action source.

## Existing features retained

- Posts, Pages, and editable CPTs
- CSV and XLSX preview
- Manual bulk selection
- Native WordPress Published → Draft bulk action
- Search/filtering
- Activity logs
- Capability checks
- Nonce protection
- Duplicate ID normalization

## Install / update

1. Back up the site/database.
2. Upload the ZIP through **Plugins → Add New Plugin → Upload Plugin**, or replace the existing plugin folder.
3. Activate/update the plugin.
4. Open **Tools → Bulk Draft Published**.

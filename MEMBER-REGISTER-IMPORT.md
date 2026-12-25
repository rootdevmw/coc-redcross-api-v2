# Redcross member register

The member profile and Excel import now use the 30 columns from the supplied
Church of Christ at Redcross workbook. The workbook currently has headings but
no populated member rows, so uploading that untouched file will preview zero
members and will not change the database.

## What the update stores

The migration adds nullable member-register columns and a nullable unique
`memberNumber` field. Existing member rows keep their current IDs, names,
phone numbers, status, title, baptism values, biography, photos, account links,
homecell assignments and ministry assignments. New register columns start
empty for existing members.

Imports match an existing profile by the workbook ID when it is filled in. If
ID is blank, they match an exact first, middle and last name only when there is
one current match. Ambiguous names stop the import. Blank workbook cells keep
existing values. The import does not change church title, status, biography,
photo, account, homecell or ministry assignments. New rows are created as
members with no title or church connections assigned.

## Apply the database update

1. Take a database backup before deployment. For MySQL or MariaDB, use the
   normal production backup process or `mysqldump --single-transaction` against
   the database named by `DATABASE_URL`.
2. Apply the release to staging first and confirm `DATABASE_URL` points to the
   intended staging database.
3. From the `api` directory, apply the additive migration and regenerate the
   Prisma client:

   ```bash
   npx prisma migrate deploy
   npx prisma generate
   npm run build
   ```

4. Restart the API and deploy the matching `site-v2` build.
5. Confirm existing profiles still open and their previous details remain. Then
   use **Add a member → Import Excel / CSV**. Review the preview before
   importing. The import reports how many profiles were created or updated.

Do not run `prisma migrate reset` against a database with member data. If the
application release needs to be rolled back, leave the new nullable columns in
place; removing them would delete register values entered after deployment.

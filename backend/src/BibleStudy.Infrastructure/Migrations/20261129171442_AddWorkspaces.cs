using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BibleStudy.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddWorkspaces : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Boards_UserId_NormalizedName",
                table: "Boards");

            migrationBuilder.AddColumn<string>(
                name: "Workspace",
                table: "Notes",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "Bible");

            migrationBuilder.AddColumn<string>(
                name: "BookRef",
                table: "Boards",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Kind",
                table: "Boards",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "Board");

            migrationBuilder.AddColumn<string>(
                name: "Workspace",
                table: "Boards",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "Shared");

            // Existing data:
            // - Existing boards mixed Bible notes and quotes, so they become
            //   Shared boards (the column default above).
            // - Notes on a verse are Bible notes (default). Standalone notes
            //   that are on a board were written there, so they become Shared;
            //   standalone notes on no board stay Bible so they still show up
            //   on the Bible notes page.
            // - Every Bible book with notes gets its book board, holding those notes.
            migrationBuilder.Sql("""
                UPDATE "Notes" n SET "Workspace" = 'Shared'
                WHERE n."Book" IS NULL
                  AND EXISTS (SELECT 1 FROM "BoardNotes" bn WHERE bn."NoteId" = n."Id");

                INSERT INTO "Boards" ("Workspace", "Kind", "BookRef", "Name", "NormalizedName", "CreatedAt", "UserId")
                SELECT 'Bible', 'Book', n."Book", n."Book", upper(n."Book"), min(n."CreatedAt"), n."UserId"
                FROM "Notes" n
                WHERE n."Book" IS NOT NULL
                GROUP BY n."UserId", n."Book";

                INSERT INTO "BoardNotes" ("BoardId", "NoteId", "AddedAt")
                SELECT b."Id", n."Id", n."CreatedAt"
                FROM "Notes" n
                JOIN "Boards" b ON b."UserId" = n."UserId" AND b."Kind" = 'Book'
                               AND b."Workspace" = 'Bible' AND b."BookRef" = n."Book";
                """);

            migrationBuilder.CreateIndex(
                name: "IX_Notes_UserId_Workspace",
                table: "Notes",
                columns: new[] { "UserId", "Workspace" });

            migrationBuilder.AddCheckConstraint(
                name: "CK_Notes_BibleReferenceWorkspace",
                table: "Notes",
                sql: "\"Book\" IS NULL OR \"Workspace\" = 'Bible'");

            migrationBuilder.CreateIndex(
                name: "IX_Boards_UserId_Workspace_BookRef",
                table: "Boards",
                columns: new[] { "UserId", "Workspace", "BookRef" },
                unique: true,
                filter: "\"Kind\" = 'Book'");

            migrationBuilder.CreateIndex(
                name: "IX_Boards_UserId_Workspace_NormalizedName",
                table: "Boards",
                columns: new[] { "UserId", "Workspace", "NormalizedName" },
                unique: true,
                filter: "\"Kind\" = 'Board'");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Boards_BookRef",
                table: "Boards",
                sql: "(\"Kind\" = 'Book' AND \"BookRef\" IS NOT NULL) OR (\"Kind\" = 'Board' AND \"BookRef\" IS NULL)");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Book boards did not exist before; their notes are kept.
            migrationBuilder.Sql("""DELETE FROM "Boards" WHERE "Kind" = 'Book';""");

            migrationBuilder.DropIndex(
                name: "IX_Notes_UserId_Workspace",
                table: "Notes");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Notes_BibleReferenceWorkspace",
                table: "Notes");

            migrationBuilder.DropIndex(
                name: "IX_Boards_UserId_Workspace_BookRef",
                table: "Boards");

            migrationBuilder.DropIndex(
                name: "IX_Boards_UserId_Workspace_NormalizedName",
                table: "Boards");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Boards_BookRef",
                table: "Boards");

            migrationBuilder.DropColumn(
                name: "Workspace",
                table: "Notes");

            migrationBuilder.DropColumn(
                name: "BookRef",
                table: "Boards");

            migrationBuilder.DropColumn(
                name: "Kind",
                table: "Boards");

            migrationBuilder.DropColumn(
                name: "Workspace",
                table: "Boards");

            migrationBuilder.CreateIndex(
                name: "IX_Boards_UserId_NormalizedName",
                table: "Boards",
                columns: new[] { "UserId", "NormalizedName" },
                unique: true);
        }
    }
}

using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace BibleStudy.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddLibraryBooks : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Boards_BookRef",
                table: "Boards");

            migrationBuilder.AddColumn<int>(
                name: "LibraryBookId",
                table: "Notes",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Location",
                table: "Notes",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "LibraryBookId",
                table: "Boards",
                type: "integer",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "LibraryBooks",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    OpenLibraryKey = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: true),
                    Title = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    Authors = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true),
                    CoverId = table.Column<int>(type: "integer", nullable: true),
                    FirstPublishYear = table.Column<int>(type: "integer", nullable: true),
                    PageCount = table.Column<int>(type: "integer", nullable: true),
                    Status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Rating = table.Column<int>(type: "integer", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    FinishedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    UserId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LibraryBooks", x => x.Id);
                    table.CheckConstraint("CK_LibraryBooks_Rating", "\"Rating\" IS NULL OR (\"Rating\" BETWEEN 1 AND 5)");
                    table.ForeignKey(
                        name: "FK_LibraryBooks_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Notes_LibraryBookId",
                table: "Notes",
                column: "LibraryBookId");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Notes_LibraryBookWorkspace",
                table: "Notes",
                sql: "\"LibraryBookId\" IS NULL OR \"Workspace\" = 'Library'");

            migrationBuilder.CreateIndex(
                name: "IX_Boards_LibraryBookId",
                table: "Boards",
                column: "LibraryBookId",
                unique: true,
                filter: "\"LibraryBookId\" IS NOT NULL");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Boards_BookRef",
                table: "Boards",
                sql: "(\"Kind\" = 'Book' AND ((\"BookRef\" IS NOT NULL) <> (\"LibraryBookId\" IS NOT NULL))) OR (\"Kind\" = 'Board' AND \"BookRef\" IS NULL AND \"LibraryBookId\" IS NULL)");

            migrationBuilder.CreateIndex(
                name: "IX_LibraryBooks_UserId_OpenLibraryKey",
                table: "LibraryBooks",
                columns: new[] { "UserId", "OpenLibraryKey" },
                unique: true,
                filter: "\"OpenLibraryKey\" IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_LibraryBooks_UserId_Status",
                table: "LibraryBooks",
                columns: new[] { "UserId", "Status" });

            migrationBuilder.AddForeignKey(
                name: "FK_Boards_LibraryBooks_LibraryBookId",
                table: "Boards",
                column: "LibraryBookId",
                principalTable: "LibraryBooks",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_Notes_LibraryBooks_LibraryBookId",
                table: "Notes",
                column: "LibraryBookId",
                principalTable: "LibraryBooks",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Library book canvases cannot exist under the old CK_Boards_BookRef.
            migrationBuilder.Sql("DELETE FROM \"Boards\" WHERE \"LibraryBookId\" IS NOT NULL;");

            migrationBuilder.DropForeignKey(
                name: "FK_Boards_LibraryBooks_LibraryBookId",
                table: "Boards");

            migrationBuilder.DropForeignKey(
                name: "FK_Notes_LibraryBooks_LibraryBookId",
                table: "Notes");

            migrationBuilder.DropTable(
                name: "LibraryBooks");

            migrationBuilder.DropIndex(
                name: "IX_Notes_LibraryBookId",
                table: "Notes");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Notes_LibraryBookWorkspace",
                table: "Notes");

            migrationBuilder.DropIndex(
                name: "IX_Boards_LibraryBookId",
                table: "Boards");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Boards_BookRef",
                table: "Boards");

            migrationBuilder.DropColumn(
                name: "LibraryBookId",
                table: "Notes");

            migrationBuilder.DropColumn(
                name: "Location",
                table: "Notes");

            migrationBuilder.DropColumn(
                name: "LibraryBookId",
                table: "Boards");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Boards_BookRef",
                table: "Boards",
                sql: "(\"Kind\" = 'Book' AND \"BookRef\" IS NOT NULL) OR (\"Kind\" = 'Board' AND \"BookRef\" IS NULL)");
        }
    }
}

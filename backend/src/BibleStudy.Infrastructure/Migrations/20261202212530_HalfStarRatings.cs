using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BibleStudy.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class HalfStarRatings : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_LibraryBooks_Rating",
                table: "LibraryBooks");

            migrationBuilder.AlterColumn<decimal>(
                name: "Rating",
                table: "LibraryBooks",
                type: "numeric(2,1)",
                precision: 2,
                scale: 1,
                nullable: true,
                oldClrType: typeof(int),
                oldType: "integer",
                oldNullable: true);

            migrationBuilder.AddCheckConstraint(
                name: "CK_LibraryBooks_Rating",
                table: "LibraryBooks",
                sql: "\"Rating\" IS NULL OR (\"Rating\" BETWEEN 0.5 AND 5 AND \"Rating\" * 2 = floor(\"Rating\" * 2))");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_LibraryBooks_Rating",
                table: "LibraryBooks");

            migrationBuilder.AlterColumn<int>(
                name: "Rating",
                table: "LibraryBooks",
                type: "integer",
                nullable: true,
                oldClrType: typeof(decimal),
                oldType: "numeric(2,1)",
                oldPrecision: 2,
                oldScale: 1,
                oldNullable: true);

            migrationBuilder.AddCheckConstraint(
                name: "CK_LibraryBooks_Rating",
                table: "LibraryBooks",
                sql: "\"Rating\" IS NULL OR (\"Rating\" BETWEEN 1 AND 5)");
        }
    }
}

using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BibleStudy.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddBoardNotePositions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<double>(
                name: "X",
                table: "BoardNotes",
                type: "double precision",
                nullable: true);

            migrationBuilder.AddColumn<double>(
                name: "Y",
                table: "BoardNotes",
                type: "double precision",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "X",
                table: "BoardNotes");

            migrationBuilder.DropColumn(
                name: "Y",
                table: "BoardNotes");
        }
    }
}

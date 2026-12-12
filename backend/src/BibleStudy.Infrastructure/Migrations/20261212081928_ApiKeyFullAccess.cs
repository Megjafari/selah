using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BibleStudy.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ApiKeyFullAccess : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "FullAccess",
                table: "ApiKeys",
                type: "boolean",
                nullable: false,
                defaultValue: false);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "FullAccess",
                table: "ApiKeys");
        }
    }
}

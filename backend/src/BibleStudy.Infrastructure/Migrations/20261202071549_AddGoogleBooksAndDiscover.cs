using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BibleStudy.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddGoogleBooksAndDiscover : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<List<string>>(
                name: "DiscoverCategories",
                table: "Users",
                type: "text[]",
                nullable: false,
                defaultValueSql: "'{}'");

            migrationBuilder.AddColumn<string>(
                name: "Categories",
                table: "LibraryBooks",
                type: "character varying(300)",
                maxLength: 300,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CoverUrl",
                table: "LibraryBooks",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Description",
                table: "LibraryBooks",
                type: "character varying(4000)",
                maxLength: 4000,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "DetailsCheckedAt",
                table: "LibraryBooks",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "GoogleBooksId",
                table: "LibraryBooks",
                type: "character varying(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Publisher",
                table: "LibraryBooks",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_LibraryBooks_UserId_GoogleBooksId",
                table: "LibraryBooks",
                columns: new[] { "UserId", "GoogleBooksId" },
                unique: true,
                filter: "\"GoogleBooksId\" IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_LibraryBooks_UserId_GoogleBooksId",
                table: "LibraryBooks");

            migrationBuilder.DropColumn(
                name: "DiscoverCategories",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "Categories",
                table: "LibraryBooks");

            migrationBuilder.DropColumn(
                name: "CoverUrl",
                table: "LibraryBooks");

            migrationBuilder.DropColumn(
                name: "Description",
                table: "LibraryBooks");

            migrationBuilder.DropColumn(
                name: "DetailsCheckedAt",
                table: "LibraryBooks");

            migrationBuilder.DropColumn(
                name: "GoogleBooksId",
                table: "LibraryBooks");

            migrationBuilder.DropColumn(
                name: "Publisher",
                table: "LibraryBooks");
        }
    }
}

using BibleStudy.Application.Interfaces;
using BibleStudy.Application.Services;
using BibleStudy.Infrastructure.Data;
using BibleStudy.Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;
using BibleStudy.Infrastructure.Bible;
using BibleStudy.Infrastructure.Library;
using System.Text;
using BibleStudy.Application.Auth;
using BibleStudy.Infrastructure.Auth;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using BibleStudy.Api.Auth;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;
using System.Threading.RateLimiting;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("DefaultConnection")));


// Auth
builder.Services.AddScoped<IUserRepository, UserRepository>();
builder.Services.AddScoped<IRefreshTokenRepository, RefreshTokenRepository>();
builder.Services.AddScoped<AuthService>();
builder.Services.AddScoped<IAuthService>(sp => sp.GetRequiredService<AuthService>());
builder.Services.AddScoped<IAccountService>(sp => sp.GetRequiredService<AuthService>());
builder.Services.AddSingleton<IPasswordHasher, PasswordHasher>();
// Google sign-in; off until Google__ClientId is set.
builder.Services.AddSingleton<IGoogleTokenValidator, GoogleTokenValidator>();

// Current user (reads the user id from the JWT)
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUser, CurrentUser>();

// Repositories
builder.Services.AddScoped<IPlanRepository, PlanRepository>();
builder.Services.AddScoped<INoteRepository, NoteRepository>();
builder.Services.AddScoped<IBoardRepository, BoardRepository>();
builder.Services.AddScoped<ILibraryBookRepository, LibraryBookRepository>();
builder.Services.AddScoped<ICanvasElementRepository, CanvasElementRepository>();
builder.Services.AddScoped<IHighlightRepository, HighlightRepository>();
builder.Services.AddScoped<IReadingRepository, ReadingRepository>();
builder.Services.AddScoped<IChapterProgressRepository, ChapterProgressRepository>();
builder.Services.AddScoped<IReadingActivityRepository, ReadingActivityRepository>();
builder.Services.AddScoped<IApiKeyRepository, ApiKeyRepository>();

// Services
builder.Services.AddScoped<IPlanService, PlanService>();
builder.Services.AddScoped<INoteService, NoteService>();
builder.Services.AddScoped<IBoardService, BoardService>();
builder.Services.AddScoped<ILibraryService, LibraryService>();
builder.Services.AddScoped<ICanvasService, CanvasService>();
builder.Services.AddScoped<IHighlightService, HighlightService>();
builder.Services.AddScoped<IReadingService, ReadingService>();
builder.Services.AddScoped<IReadingProgressService, ReadingProgressService>();
builder.Services.AddScoped<IApiKeyService, ApiKeyService>();

// Add services to the container.
// Enums (e.g. note kind) are sent as camelCase strings: "reflection", "quote".
builder.Services.AddControllers()
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(
        new System.Text.Json.Serialization.JsonStringEnumConverter(System.Text.Json.JsonNamingPolicy.CamelCase)));
builder.Services.AddMemoryCache();
builder.Services.AddHttpClient<IBibleTextProvider, BibleApiTextProvider>();
builder.Services.AddHttpClient<IAuthorInfoProvider, WikipediaAuthorProvider>();
builder.Services.AddHttpClient<ICoverImageSource, CoverImageSource>();
// Google Books when GoogleBooks__ApiKey is set; Open Library otherwise.
if (GoogleBooksProvider.IsConfigured(builder.Configuration))
    builder.Services.AddHttpClient<IBookSearchProvider, GoogleBooksProvider>();
else
    builder.Services.AddHttpClient<IBookSearchProvider, OpenLibrarySearchProvider>();

// Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
builder.Services.AddOpenApi();

builder.Services.Configure<JwtSettings>(builder.Configuration.GetSection("Jwt"));
var jwtSettings = builder.Configuration.GetSection("Jwt").Get<JwtSettings>()!;
if (string.IsNullOrWhiteSpace(jwtSettings.Secret) || jwtSettings.Secret.Length < 32)
    throw new InvalidOperationException("Jwt:Secret must be set to a random string of at least 32 characters (env: Jwt__Secret).");

// Sign-in tokens from the app, or keys made for AI tools ("selah_…").
builder.Services.AddAuthentication("JwtOrApiKey")
    .AddPolicyScheme("JwtOrApiKey", null, options => options.ForwardDefaultSelector = context =>
        ApiKeyAuthentication.HasKey(context.Request) ? ApiKeyAuthentication.Scheme : JwtBearerDefaults.AuthenticationScheme)
    .AddScheme<AuthenticationSchemeOptions, ApiKeyAuthentication>(ApiKeyAuthentication.Scheme, null)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwtSettings.Issuer,
            ValidAudience = jwtSettings.Audience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSettings.Secret))
        };
    });

builder.Services.AddAuthorization();

// CORS: origins come from configuration (env vars in production)
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        policy.WithOrigins(allowedOrigins)
              .AllowAnyHeader()
              .AllowAnyMethod();
    });
});

builder.Services.AddHealthChecks();

// Throttle credential endpoints (per client IP) against brute force, and
// Bible text and book search (per user) so one account cannot drain the
// upstream quotas.
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("auth", httpContext => RateLimitPartition.GetFixedWindowLimiter(
        ClientIp.Get(httpContext),
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1) }));
    options.AddPolicy("bible", httpContext => RateLimitPartition.GetFixedWindowLimiter(
        UserPartition(httpContext),
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 120, Window = TimeSpan.FromMinutes(1) }));
    // Laying out a graph is heavy, and keys for AI tools may call it in a loop.
    options.AddPolicy("canvas-graph", httpContext => RateLimitPartition.GetFixedWindowLimiter(
        UserPartition(httpContext),
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 20, Window = TimeSpan.FromMinutes(1) }));
    options.AddPolicy("library-search", httpContext => RateLimitPartition.GetFixedWindowLimiter(
        UserPartition(httpContext),
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 30, Window = TimeSpan.FromMinutes(1) }));
});

// Behind Coolify's reverse proxy: trust X-Forwarded-* so client IP and scheme are correct.
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.KnownIPNetworks.Clear();
    options.KnownProxies.Clear();
});

var app = builder.Build();

// Apply pending migrations on startup (Coolify runs no manual migration step).
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    db.Database.Migrate();
}

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.UseHttpsRedirection();
}

app.UseForwardedHeaders();
app.UseCors();
app.UseAuthentication();
// What a key may do: see ApiKeyAccess.
app.Use(async (context, next) =>
{
    if (context.User.HasClaim(c => c.Type == ApiKeyAuthentication.KeyClaim)
        && !ApiKeyAccess.Allows(
            context.Request.Method,
            context.Request.Path,
            context.User.HasClaim(c => c.Type == ApiKeyAuthentication.FullAccessClaim)))
    {
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        return;
    }
    await next();
});
// After authentication so the "bible" policy can partition by user.
app.UseRateLimiter();
app.UseAuthorization();
app.MapControllers();
app.MapHealthChecks("/health");

app.Run();

static string UserPartition(HttpContext httpContext)
    => httpContext.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value
        ?? httpContext.User.FindFirst("sub")?.Value
        ?? ClientIp.Get(httpContext);
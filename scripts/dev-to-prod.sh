#!/usr/bin/env zsh
set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color
BOLD='\033[1m'

# Unicode characters
CHECK="✓"
CROSS="✗"
ARROW="→"
INFO="ℹ"

# Script directory (zsh-compatible)
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

# Output files
ENV_FRONTEND="$PROJECT_ROOT/frontend/.env"
ENV_MOBILE="$PROJECT_ROOT/mobile/.env"
ENV_SUPABASE="$PROJECT_ROOT/supabase/functions/.env"
ENV_TRIGGER="$PROJECT_ROOT/trigger/.env"
ENV_GITHUB="$PROJECT_ROOT/.github/workflows/.env"
ENV_CACHE="$PROJECT_ROOT/.env.tmp"

# Collected variables
declare -A VARS

# Helper functions
print_header() {
    echo ""
    echo -e "${BOLD}${PURPLE}╔════════════════════════════════════════════════════════════════╗${NC}"
    echo -e "${BOLD}${PURPLE}║${NC} ${BOLD}${1}${NC}"
    echo -e "${BOLD}${PURPLE}╚════════════════════════════════════════════════════════════════╝${NC}"
    echo ""
}

print_section() {
    echo ""
    echo -e "${BOLD}${BLUE}▓▓▓ ${1} ▓▓▓${NC}"
    echo ""
}

print_info() {
    echo -e "${CYAN}${INFO} ${1}${NC}"
}

print_success() {
    echo -e "${GREEN}${CHECK} ${1}${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠ ${1}${NC}"
}

print_error() {
    echo -e "${RED}${CROSS} ${1}${NC}"
}

print_step() {
    echo -e "${BOLD}${YELLOW}${ARROW}${NC} ${1}"
}

ask_question() {
    local prompt="$1"
    local var_name="$2"
    local default="$3"
    local secret="${4:-false}"
    
    echo ""
    echo -e "${BOLD}${prompt}${NC}"
    
    # Show default (either provided or from cache)
    if [ -n "$default" ]; then
        echo -e "${CYAN}(default: ${default})${NC}"
    fi
    
    if [ "$secret" = "true" ]; then
        read -s "value?> "
        echo ""
    else
        read "value?> "
    fi
    
    # Use default if no value entered
    if [ -z "$value" ] && [ -n "$default" ]; then
        value="$default"
    fi
    
    VARS[$var_name]="$value"
    
    # Save to cache immediately (for resumability)
    save_to_cache "$var_name" "$value"
}

ask_yes_no() {
    local prompt="$1"
    echo ""
    echo -e "${BOLD}${prompt}${NC} ${CYAN}(y/n)${NC}"
    read "response?> "
    case "$response" in
        [yY][eE][sS]|[yY]) return 0 ;;
        *) return 1 ;;
    esac
}

show_instructions() {
    local title="$1"
    local url="$2"
    shift 2
    local steps=("$@")
    
    echo ""
    echo -e "${PURPLE}┌─────────────────────────────────────────────────────┐${NC}"
    echo -e "${PURPLE}│${NC} ${BOLD}${title}${NC}"
    echo -e "${PURPLE}└─────────────────────────────────────────────────────┘${NC}"
    
    if [ -n "$url" ]; then
        echo -e "${CYAN}🔗 URL: ${url}${NC}"
        echo ""
    fi
    
    for step in "${steps[@]}"; do
        echo -e "  ${YELLOW}${ARROW}${NC} ${step}"
    done
    echo ""
}

# Cache management functions
load_cache() {
    if [ -f "$ENV_CACHE" ]; then
        print_info "Found previous configuration - loading cached values..."
        while IFS='=' read -r key value; do
            # Skip comments and empty lines
            [[ "$key" =~ ^#.*$ ]] && continue
            [[ -z "$key" ]] && continue
            VARS[$key]="$value"
        done < "$ENV_CACHE"
        echo ""
    fi
}

save_to_cache() {
    local key="$1"
    local value="$2"
    
    # Create cache file if it doesn't exist
    if [ ! -f "$ENV_CACHE" ]; then
        echo "# Production environment cache - auto-generated" > "$ENV_CACHE"
        echo "# This file is deleted on successful completion" >> "$ENV_CACHE"
        echo "" >> "$ENV_CACHE"
    fi
    
    # Update or append the value
    if grep -q "^${key}=" "$ENV_CACHE" 2>/dev/null; then
        # Update existing
        sed -i '' "s|^${key}=.*|${key}=${value}|" "$ENV_CACHE"
    else
        # Append new
        echo "${key}=${value}" >> "$ENV_CACHE"
    fi
}

get_cached_value() {
    local key="$1"
    echo "${VARS[$key]}"
}

cleanup_cache() {
    if [ -f "$ENV_CACHE" ]; then
        rm -f "$ENV_CACHE"
        print_success "Cleaned up temporary cache file"
    fi
}

# ============================================================================
# MAIN SCRIPT
# ============================================================================

clear
print_header "       Production Environment Configuration Wizard       "

echo -e "${CYAN}This interactive script will help you set up your production environment.${NC}"
echo -e "${CYAN}It will guide you through each service and generate .env files.${NC}"
echo ""

# Load cached values from previous run
load_cache

if [ -f "$ENV_CACHE" ]; then
    print_success "Found cached values from previous run"
    echo -e "${CYAN}Press Enter to keep previous values, or type new ones to update${NC}"
    echo ""
fi

if ! ask_yes_no "Ready to begin?"; then
    echo "Exiting. Run this script again when you're ready."
    if [ -f "$ENV_CACHE" ]; then
        print_info "Your progress has been saved to .env.tmp"
    fi
    exit 0
fi

# ============================================================================
# SERVICE SELECTION
# ============================================================================

print_header "Select Services to Configure"

print_info "Choose which services you want to set up."
print_info "You can always run this script again to add more services later."
echo ""

# Core services
SETUP_SUPABASE=true  # Always required
echo -e "${GREEN}✓${NC} Supabase (backend) - ${BOLD}Required${NC}"

if ask_yes_no "Set up Vercel (frontend hosting)?"; then
    SETUP_FRONTEND=true
    echo -e "${GREEN}✓${NC} Frontend deployment will be configured"
else
    SETUP_FRONTEND=false
    print_info "Skipping frontend setup"
fi

if ask_yes_no "Set up Mobile deployment (Expo/EAS)?"; then
    SETUP_MOBILE=true
    echo -e "${GREEN}✓${NC} Mobile deployment will be configured"
else
    SETUP_MOBILE=false
    print_info "Skipping mobile setup"
fi

if ask_yes_no "Set up Trigger.dev (background jobs)?"; then
    SETUP_TRIGGER=true
    echo -e "${GREEN}✓${NC} Trigger.dev will be configured"
else
    SETUP_TRIGGER=false
    print_info "Skipping Trigger.dev setup"
fi

# Monitoring services
echo ""
print_info "Optional monitoring services:"

if ask_yes_no "Set up Sentry (error tracking)?"; then
    SETUP_SENTRY=true
    echo -e "${GREEN}✓${NC} Sentry will be configured"
else
    SETUP_SENTRY=false
    print_info "Skipping Sentry"
fi

if ask_yes_no "Set up PostHog (analytics)?"; then
    SETUP_POSTHOG=true
    echo -e "${GREEN}✓${NC} PostHog will be configured"
else
    SETUP_POSTHOG=false
    print_info "Skipping PostHog"
fi

if ask_yes_no "Set up Langfuse (LLM observability)?"; then
    SETUP_LANGFUSE=true
    echo -e "${GREEN}✓${NC} Langfuse will be configured"
else
    SETUP_LANGFUSE=false
    print_info "Skipping Langfuse"
fi

# Summary
echo ""
print_section "Configuration Summary"
echo -e "${BOLD}Services to configure:${NC}"
echo "  • Supabase (backend)"
[ "$SETUP_FRONTEND" = true ] && echo "  • Vercel (frontend)"
[ "$SETUP_MOBILE" = true ] && echo "  • Expo/EAS (mobile)"
[ "$SETUP_TRIGGER" = true ] && echo "  • Trigger.dev (background jobs)"
[ "$SETUP_SENTRY" = true ] && echo "  • Sentry (error tracking)"
[ "$SETUP_POSTHOG" = true ] && echo "  • PostHog (analytics)"
[ "$SETUP_LANGFUSE" = true ] && echo "  • Langfuse (LLM observability)"
echo ""

if ! ask_yes_no "Proceed with these services?"; then
    echo "Exiting. Run this script again to reconfigure."
    exit 0
fi

# ============================================================================
# SUPABASE CONFIGURATION
# ============================================================================

print_header "STEP 1: Supabase Configuration"

print_info "Supabase is your backend (database, auth, edge functions)"

# ============================================================================
# 1. Project Settings → API (get URL, keys)
# ============================================================================

show_instructions \
    "Get API Credentials" \
    "https://supabase.com/dashboard" \
    "1. Go to your project dashboard" \
    "2. Click 'Project Settings' → 'API'" \
    "3. Copy all values from this page:"

ask_question "Supabase Project URL (e.g., https://xxx.supabase.co):" "SUPABASE_URL" "$(get_cached_value 'SUPABASE_URL')"
ask_question "Supabase Publishable Key (starts with 'eyJ...'):" "SUPABASE_PUBLISHABLE_KEY" "$(get_cached_value 'SUPABASE_PUBLISHABLE_KEY')"

echo ""
print_info "Scroll down to 'Service role key' section on the same page"
ask_question "Supabase Secret Key (starts with 'eyJ...'):" "SUPABASE_SECRET_KEY" "$(get_cached_value 'SUPABASE_SECRET_KEY')" "true"

# ============================================================================
# 2. Project Settings → General (get Project ID)
# ============================================================================

echo ""
show_instructions \
    "Get Project ID" \
    "https://supabase.com/dashboard" \
    "1. Project Settings → General" \
    "2. Copy 'Reference ID' (e.g., rgdifsbvaumsizkogien)"

ask_question "Supabase Project ID (Reference ID):" "SUPABASE_PROJECT_ID" "$(get_cached_value 'SUPABASE_PROJECT_ID')"

# ============================================================================
# 3. Account → Access Tokens (get Access Token)
# ============================================================================

echo ""
show_instructions \
    "Get Access Token for GitHub Actions" \
    "https://supabase.com/dashboard/account/tokens" \
    "1. Go to Account → Access Tokens" \
    "2. Generate new token: 'GitHub Actions'" \
    "3. Copy token value"

ask_question "Supabase Access Token:" "SUPABASE_ACCESS_TOKEN" "$(get_cached_value 'SUPABASE_ACCESS_TOKEN')" "true"

# ============================================================================
# 4. Production Domain (no dashboard needed)
# ============================================================================

echo ""
show_instructions \
    "Production Domain Configuration" \
    "" \
    "1. Enter your production domain (without https://)" \
    "2. This will be used in config.prod.toml for:" \
    "   - site_url (password reset redirect)" \
    "   - additional_redirect_urls (OAuth callbacks)" \
    "3. Example: yourapp.com"

ask_question "Production Domain (e.g., yourapp.com):" "PRODUCTION_DOMAIN" "$(get_cached_value 'PRODUCTION_DOMAIN')"

# ============================================================================
# 5. Mobile Deep Link (only if mobile is enabled)
# ============================================================================

if [ "$SETUP_MOBILE" = true ]; then
    echo ""
    print_info "Mobile App Deep Link Configuration"
    echo "For password reset and OAuth in your mobile app"
    ask_question "Mobile App URL Scheme (e.g., yourapp):" "MOBILE_SCHEME" "$(get_cached_value 'MOBILE_SCHEME')"
fi

print_success "Supabase configuration complete!"

# ============================================================================
# UPDATE PRODUCTION CONFIG
# ============================================================================

print_header "Updating Production Configuration"

print_step "Updating supabase/config.prod.toml with production URLs..."

CONFIG_PROD="$PROJECT_ROOT/supabase/config.prod.toml"

if [ ! -f "$CONFIG_PROD" ]; then
    print_error "config.prod.toml not found at $CONFIG_PROD"
    exit 1
fi

# Update site_url
sed -i '' "s|site_url = \"https://.*\"|site_url = \"https://${VARS[PRODUCTION_DOMAIN]}\"|" "$CONFIG_PROD"

# Build additional_redirect_urls array
REDIRECT_URLS="  \"https://${VARS[PRODUCTION_DOMAIN]}\",\n  \"https://www.${VARS[PRODUCTION_DOMAIN]}\""

if [ "$SETUP_MOBILE" = true ] && [ -n "${VARS[MOBILE_SCHEME]}" ]; then
    REDIRECT_URLS="${REDIRECT_URLS},\n  \"${VARS[MOBILE_SCHEME]}://reset-password\""
fi

# Update additional_redirect_urls (multi-line replacement)
# First, mark the start and end of the array
sed -i '' '/^additional_redirect_urls = \[/,/^\]/c\
additional_redirect_urls = [\
'"${REDIRECT_URLS}"'\
]' "$CONFIG_PROD"

print_success "Updated config.prod.toml with:"
echo "  • site_url: https://${VARS[PRODUCTION_DOMAIN]}"
echo "  • www redirect: https://www.${VARS[PRODUCTION_DOMAIN]}"
if [ "$SETUP_MOBILE" = true ] && [ -n "${VARS[MOBILE_SCHEME]}" ]; then
    echo "  • mobile deep link: ${VARS[MOBILE_SCHEME]}://reset-password"
fi

echo ""
print_info "This config will be used automatically in CI/CD deployments"
print_info "Your local config.toml remains unchanged for development"

# ============================================================================
# VERCEL CONFIGURATION
# ============================================================================

if [ "$SETUP_FRONTEND" = true ]; then
    print_header "STEP 2: Vercel Configuration"

    print_info "Vercel hosts your Next.js frontend"

    show_instructions \
        "Create Vercel Project Manually" \
        "https://vercel.com/new" \
        "1. Click 'Add New Project'" \
        "2. Skip 'Import Git Repository' (we use GitHub Actions)" \
        "3. Or create project manually with settings:" \
        "   - Framework: Next.js" \
        "   - Root Directory: frontend" \
        "   - Build Command: npm run build" \
        "4. After creating, go to Project Settings"

    echo ""
    show_instructions \
        "Get Project IDs" \
        "" \
        "1. In your Vercel project → Settings → General" \
        "2. Scroll down to 'Project ID' - copy this value" \
        "3. For Org ID:" \
        "   - Personal account: Go to Account Settings → General → Your ID" \
        "   - Team: Go to Team Settings → General → Team ID" \
        "   (Usually starts with 'team_' for teams or 'user_' for personal)"

    ask_question "Vercel Project ID (from Project Settings):" "VERCEL_PROJECT_ID" "$(get_cached_value 'VERCEL_PROJECT_ID')"
    ask_question "Vercel Org/Team ID:" "VERCEL_ORG_ID" "$(get_cached_value 'VERCEL_ORG_ID')"

    echo ""
    show_instructions \
        "Get Vercel Token for GitHub Actions" \
        "https://vercel.com/account/tokens" \
        "1. Account Settings → Tokens" \
        "2. Create new token: 'GitHub Actions'" \
        "3. Copy token value"

    ask_question "Vercel Token:" "VERCEL_TOKEN" "$(get_cached_value 'VERCEL_TOKEN')" "true"

    print_success "Vercel configuration complete!"
else
    print_info "Skipping Vercel configuration (not selected)"
fi

# ============================================================================
# SENTRY CONFIGURATION
# ============================================================================

if [ "$SETUP_SENTRY" = true ]; then
    print_header "STEP 3: Sentry Configuration"
    
    # Build dynamic list of projects based on selections
    SENTRY_PROJECTS=()
    [ "$SETUP_FRONTEND" = true ] && SENTRY_PROJECTS+=("frontend")
    [ "$SETUP_MOBILE" = true ] && SENTRY_PROJECTS+=("mobile")
    SENTRY_PROJECTS+=("backend")  # Always include backend (Supabase Edge Functions)
    [ "$SETUP_TRIGGER" = true ] && SENTRY_PROJECTS+=("trigger")
    
    # Join array with commas
    SENTRY_PROJECTS_STR=$(IFS=', '; echo "${SENTRY_PROJECTS[*]}")
    
    show_instructions \
        "Create Sentry Projects and Get DSNs" \
        "https://sentry.io" \
        "1. Create separate projects for: ${SENTRY_PROJECTS_STR}" \
        "   Platform types:" \
        "$([ "$SETUP_FRONTEND" = true ] && echo "   - frontend → Next.js")" \
        "$([ "$SETUP_MOBILE" = true ] && echo "   - mobile → React Native")" \
        "   - backend → Node.js (for Supabase Edge Functions)" \
        "$([ "$SETUP_TRIGGER" = true ] && echo "   - trigger → Node.js")" \
        "2. For each project: Project Settings → Client Keys → DSN"
    
    # Ask for DSNs only for selected components
    if [ "$SETUP_FRONTEND" = true ]; then
        ask_question "Sentry DSN (Frontend):" "SENTRY_DSN_FRONTEND" "$(get_cached_value 'SENTRY_DSN_FRONTEND')"
    fi
    
    if [ "$SETUP_MOBILE" = true ]; then
        ask_question "Sentry DSN (Mobile):" "SENTRY_DSN_MOBILE" "$(get_cached_value 'SENTRY_DSN_MOBILE')"
    fi
    
    ask_question "Sentry DSN (Backend):" "SENTRY_DSN_FUNCTIONS" "$(get_cached_value 'SENTRY_DSN_FUNCTIONS')"
    
    if [ "$SETUP_TRIGGER" = true ]; then
        ask_question "Sentry DSN (Trigger.dev):" "SENTRY_DSN_TRIGGER" "$(get_cached_value 'SENTRY_DSN_TRIGGER')"
    fi
    
    echo ""
    print_info "Auth Token (Optional - for better debugging)"
    echo "Allows uploading source maps so you can see readable code in error stack traces"
    echo "Without it: Errors work but stack traces show minified code"
    echo ""
    
    if ask_yes_no "Configure Sentry Auth Token for source maps? (Recommended)"; then
        show_instructions \
            "Get Auth Token" \
            "https://sentry.io/settings/account/api/auth-tokens/" \
            "1. Go to Account Settings → API → Auth Tokens" \
            "2. Click 'Create New Token'" \
            "3. Name it: 'CI/CD Source Maps'" \
            "4. Scopes: Select 'project:releases' and 'project:write'" \
            "5. Copy the token value"
        
        ask_question "Sentry Auth Token:" "SENTRY_AUTH_TOKEN" "$(get_cached_value 'SENTRY_AUTH_TOKEN')" "true"
    else
        print_info "Skipping Auth Token - you can add it later if needed"
        VARS[SENTRY_AUTH_TOKEN]=""
    fi
    
    print_success "Sentry configuration complete!"
else
    print_info "Skipping Sentry configuration (not selected)"
fi

# ============================================================================
# POSTHOG CONFIGURATION
# ============================================================================

if [ "$SETUP_POSTHOG" = true ]; then
    print_header "STEP 4: PostHog Configuration"
    
    show_instructions \
        "Get PostHog API Key" \
        "https://posthog.com" \
        "1. Create a project" \
        "2. Go to Project Settings" \
        "3. Copy API Key and Host URL"
    
    ask_question "PostHog API Key (starts with 'phc_'):" "POSTHOG_KEY" "$(get_cached_value 'POSTHOG_KEY')"
    
    # Use cached value or default
    local posthog_host_default="$(get_cached_value 'POSTHOG_HOST')"
    if [ -z "$posthog_host_default" ]; then
        posthog_host_default="https://eu.i.posthog.com"
    fi
    ask_question "PostHog Host URL:" "POSTHOG_HOST" "$posthog_host_default"
    
    print_success "PostHog configuration complete!"
else
    print_info "Skipping PostHog configuration (not selected)"
fi

# ============================================================================
# LANGFUSE CONFIGURATION
# ============================================================================

if [ "$SETUP_LANGFUSE" = true ]; then
    print_header "STEP 5: Langfuse Configuration"
    
    show_instructions \
        "Get Langfuse Keys" \
        "https://cloud.langfuse.com" \
        "1. Create a project" \
        "2. Go to Settings → API Keys" \
        "3. Copy Public and Secret keys"
    
    ask_question "Langfuse Public Key:" "LANGFUSE_PUBLIC_KEY" "$(get_cached_value 'LANGFUSE_PUBLIC_KEY')"
    ask_question "Langfuse Secret Key:" "LANGFUSE_SECRET_KEY" "$(get_cached_value 'LANGFUSE_SECRET_KEY')" "true"
    
    # Use cached value or default
    local langfuse_host_default="$(get_cached_value 'LANGFUSE_HOST')"
    if [ -z "$langfuse_host_default" ]; then
        langfuse_host_default="https://cloud.langfuse.com"
    fi
    ask_question "Langfuse Host:" "LANGFUSE_HOST" "$langfuse_host_default"
    
    print_success "Langfuse configuration complete!"
else
    print_info "Skipping Langfuse configuration (not selected)"
fi

# ============================================================================
# AI API KEYS CONFIGURATION (Optional)
# ============================================================================

print_header "AI API Keys (Optional)"

echo ""
print_info "These keys are optional and used for AI-powered features in Edge Functions"
echo ""

if ask_yes_no "Configure AI API Keys? (OpenAI, Anthropic, Google AI)"; then
    echo ""
    print_info "Leave blank to skip any individual key"
    echo ""
    
    ask_question "OpenAI API Key (optional):" "OPENAI_API_KEY" "$(get_cached_value 'OPENAI_API_KEY')" "true"
    ask_question "Anthropic API Key (optional):" "ANTHROPIC_API_KEY" "$(get_cached_value 'ANTHROPIC_API_KEY')" "true"
    ask_question "Google AI API Key (optional):" "GOOGLE_AI_API_KEY" "$(get_cached_value 'GOOGLE_AI_API_KEY')" "true"
    
    print_success "AI API Keys configuration complete!"
else
    print_info "Skipping AI API Keys configuration"
    VARS[OPENAI_API_KEY]=""
    VARS[ANTHROPIC_API_KEY]=""
    VARS[GOOGLE_AI_API_KEY]=""
fi

# ============================================================================
# TRIGGER.DEV CONFIGURATION
# ============================================================================

if [ "$SETUP_TRIGGER" = true ]; then
    print_header "STEP 6: Trigger.dev Configuration"
    
    show_instructions \
        "Get Trigger.dev Credentials" \
        "https://cloud.trigger.dev" \
        "1. Create a project" \
        "2. Get Project Ref and Secret Key from dashboard"
    
    ask_question "Trigger.dev Project Ref:" "TRIGGER_PROJECT_REF" "$(get_cached_value 'TRIGGER_PROJECT_REF')"
    ask_question "Trigger.dev Secret Key:" "TRIGGER_SECRET_KEY" "$(get_cached_value 'TRIGGER_SECRET_KEY')" "true"
    
    print_success "Trigger.dev configuration complete!"
else
    print_info "Skipping Trigger.dev configuration (not selected)"
fi

# ============================================================================
# EXPO/EAS CONFIGURATION
# ============================================================================

if [ "$SETUP_MOBILE" = true ]; then
    print_header "STEP 7: Expo/EAS Configuration"

    print_info "Expo builds and distributes your mobile apps"
    
    # First, ensure EAS is configured
    EAS_JSON="$PROJECT_ROOT/mobile/eas.json"
    
    if [ ! -f "$EAS_JSON" ]; then
        echo ""
        show_instructions \
            "Initialize EAS Build Configuration" \
            "" \
            "1. Open a new terminal" \
            "2. Run: cd mobile" \
            "3. Run: npx eas-cli login" \
            "4. Run: npx eas-cli build:configure"
        
        echo ""
        echo -e "${YELLOW}Press Enter after you've run the commands above...${NC}"
        read "dummy?Press Enter: "
        
        if [ ! -f "$EAS_JSON" ]; then
            print_error "eas.json still not found at $EAS_JSON"
            print_error "Please run: cd mobile && npx eas-cli build:configure"
            exit 1
        fi
        
        print_success "Found eas.json"
    else
        print_info "Found existing eas.json"
    fi
    
    # ============================================================================
    # UPDATE EAS.JSON WITH ENVIRONMENT VARIABLES
    # ============================================================================
    
    print_step "Updating mobile/eas.json with production environment variables..."
    
    # Build env object for production profile
    ENV_VARS="      \"env\": {\n"
    ENV_VARS="${ENV_VARS}        \"EXPO_PUBLIC_SUPABASE_URL\": \"${VARS[SUPABASE_URL]}\",\n"
    ENV_VARS="${ENV_VARS}        \"EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY\": \"${VARS[SUPABASE_PUBLISHABLE_KEY]}\""
    
    if [ "$SETUP_SENTRY" = true ]; then
        ENV_VARS="${ENV_VARS},\n        \"EXPO_PUBLIC_SENTRY_DSN\": \"${VARS[SENTRY_DSN_MOBILE]}\""
    fi
    
    if [ "$SETUP_POSTHOG" = true ]; then
        ENV_VARS="${ENV_VARS},\n        \"EXPO_PUBLIC_POSTHOG_KEY\": \"${VARS[POSTHOG_KEY]}\",\n"
        ENV_VARS="${ENV_VARS}        \"EXPO_PUBLIC_POSTHOG_HOST\": \"${VARS[POSTHOG_HOST]}\""
    fi
    
    ENV_VARS="${ENV_VARS}\n      }"
    
    # Check if production profile already has env section
    if grep -q '"production".*"env"' "$EAS_JSON"; then
        # Replace existing env section
        # This is complex, so we'll use a different approach - backup and regenerate
        print_info "Backing up existing eas.json..."
        cp "$EAS_JSON" "${EAS_JSON}.backup"
    fi
    
    # Use node to properly update the JSON
    node -e "
    const fs = require('fs');
    const path = '$EAS_JSON';
    const config = JSON.parse(fs.readFileSync(path, 'utf8'));
    
    // Ensure production profile exists
    if (!config.build) config.build = {};
    if (!config.build.production) config.build.production = {};
    
    // Add/update env vars
    config.build.production.env = {
      EXPO_PUBLIC_SUPABASE_URL: '${VARS[SUPABASE_URL]}',
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '${VARS[SUPABASE_PUBLISHABLE_KEY]}'
    };
    
    $([ "$SETUP_SENTRY" = true ] && echo "config.build.production.env.EXPO_PUBLIC_SENTRY_DSN = '${VARS[SENTRY_DSN_MOBILE]}';")
    $([ "$SETUP_POSTHOG" = true ] && echo "config.build.production.env.EXPO_PUBLIC_POSTHOG_KEY = '${VARS[POSTHOG_KEY]}';")
    $([ "$SETUP_POSTHOG" = true ] && echo "config.build.production.env.EXPO_PUBLIC_POSTHOG_HOST = '${VARS[POSTHOG_HOST]}';")
    
    // Add Android build configuration (iOS uses defaults)
    if (!config.build.production.android) config.build.production.android = {};
    config.build.production.android.buildType = 'app-bundle';
    
    fs.writeFileSync(path, JSON.stringify(config, null, 2) + '\\n');
    "
    
    print_success "Updated mobile/eas.json with production environment variables"
    echo "  • EXPO_PUBLIC_SUPABASE_URL"
    echo "  • EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY"
    [ "$SETUP_SENTRY" = true ] && echo "  • EXPO_PUBLIC_SENTRY_DSN"
    [ "$SETUP_POSTHOG" = true ] && echo "  • EXPO_PUBLIC_POSTHOG_KEY"
    [ "$SETUP_POSTHOG" = true ] && echo "  • EXPO_PUBLIC_POSTHOG_HOST"
    
    # ============================================================================
    # GET EXPO TOKEN FOR GITHUB ACTIONS
    # ============================================================================
    
    echo ""
    show_instructions \
        "Get Expo Token for GitHub Actions" \
        "https://expo.dev/accounts/[account]/settings/access-tokens" \
        "1. Account Settings → Access Tokens" \
        "2. Create new token: 'GitHub Actions'" \
        "3. Copy token value"
    
    ask_question "Expo Token:" "EXPO_TOKEN" "$(get_cached_value 'EXPO_TOKEN')" "true"
    
    print_success "Expo configuration complete!"
    
    echo ""
    if ask_yes_no "Do you have app store credentials for automated submission?"; then
        SETUP_MOBILE_SUBMIT=true
        
        if ask_yes_no "Configure iOS App Store submission?"; then
            echo ""
            print_info "You need an Apple Developer account (\$99/year) and an App Store Connect API Key"
            echo ""
            show_instructions \
                "Get iOS App Store Connect API Key" \
                "https://appstoreconnect.apple.com/access/api" \
                "1. Sign in to App Store Connect" \
                "2. Users and Access → Keys → API Keys" \
                "3. Click '+' to create new key" \
                "4. Name: 'CI/CD Automation', Access: Admin or App Manager" \
                "5. Download .p8 file (save it - can't download again!)" \
                "6. Copy the Key ID (10 characters)" \
                "7. Copy the Issuer ID (UUID at top of page)"
            
            ask_question "Apple API Key ID (10 characters, e.g., XXXXXXXXXX):" "APPLE_API_KEY_ID" "$(get_cached_value 'APPLE_API_KEY_ID')"
            ask_question "Apple API Key Issuer ID (UUID format):" "APPLE_API_KEY_ISSUER" "$(get_cached_value 'APPLE_API_KEY_ISSUER')"
            
            echo ""
            print_info "For APPLE_API_KEY_P8, base64 encode your downloaded .p8 file:"
            echo -e "  ${CYAN}cat /path/to/AuthKey_XXXXXXXXXX.p8 | base64${NC}"
            echo ""
            
            ask_question "Apple API Key P8 (base64 encoded):" "APPLE_API_KEY_P8" "$(get_cached_value 'APPLE_API_KEY_P8')" "true"
            
            echo ""
            print_info "Additional info needed for eas.json:"
            ask_question "Apple ID (email for App Store Connect, e.g., admin@company.com):" "APPLE_ID" "$(get_cached_value 'APPLE_ID')"
            ask_question "App Store Connect App ID (10-digit number from app page URL):" "ASC_APP_ID" "$(get_cached_value 'ASC_APP_ID')"
        fi
        
        echo ""
        if ask_yes_no "Configure Android Play Store submission?"; then
            echo ""
            print_info "You need a Google Play Console account (\$25 one-time) and API access"
            echo ""
            show_instructions \
                "Get Google Play Service Account JSON" \
                "https://play.google.com/console" \
                "1. Open Google Play Console" \
                "2. Setup → API access" \
                "3. Create new service account (or link existing)" \
                "4. Grant permissions: Release manager (or Admin)" \
                "5. Click on service account email → Keys tab" \
                "6. Add Key → Create new key → JSON" \
                "7. Download the JSON file"
            
            echo ""
            print_info "Paste the ENTIRE JSON content from the file (it will be hidden)"
            echo "Tip: cat service-account-key.json | pbcopy (macOS) to copy to clipboard"
            echo ""
            ask_question "Google Services JSON (entire file content):" "GOOGLE_SERVICES_JSON" "$(get_cached_value 'GOOGLE_SERVICES_JSON')" "true"
            
            echo ""
            print_info "Save the JSON content to mobile/google-services.json"
            echo "Creating mobile/google-services.json..."
            echo "${VARS[GOOGLE_SERVICES_JSON]}" > "$PROJECT_ROOT/mobile/google-services.json"
            print_success "Created mobile/google-services.json"
        fi
        
        # ============================================================================
        # UPDATE EAS.JSON WITH SUBMIT CONFIGURATION
        # ============================================================================
        
        echo ""
        print_step "Updating mobile/eas.json with submission configuration..."
        
        node -e "
        const fs = require('fs');
        const path = '$EAS_JSON';
        const config = JSON.parse(fs.readFileSync(path, 'utf8'));
        
        // Ensure submit section exists
        if (!config.submit) config.submit = {};
        if (!config.submit.production) config.submit.production = {};
        
        // Add iOS submission config if provided
        const hasIOS = '${VARS[APPLE_ID]}' !== '';
        if (hasIOS) {
          config.submit.production.ios = {
            appleId: '${VARS[APPLE_ID]}',
            ascAppId: '${VARS[ASC_APP_ID]}'
          };
        }
        
        // Add Android submission config if provided
        const hasAndroid = '${VARS[GOOGLE_SERVICES_JSON]}' !== '';
        if (hasAndroid) {
          config.submit.production.android = {
            serviceAccountKeyPath: './google-services.json',
            track: 'internal'
          };
        }
        
        fs.writeFileSync(path, JSON.stringify(config, null, 2) + '\\n');
        "
        
        print_success "Updated mobile/eas.json with submission configuration"
        [ -n "${VARS[APPLE_ID]}" ] && echo "  • iOS: appleId and ascAppId configured"
        [ -n "${VARS[GOOGLE_SERVICES_JSON]}" ] && echo "  • Android: google-services.json path configured"
        
    else
        SETUP_MOBILE_SUBMIT=false
        print_success "Manual submission configured"
        echo ""
        print_info "Next steps after your first build completes:"
        echo ""
        echo "1. ${CYAN}Create App Listings${NC}"
        echo "   • iOS: App Store Connect → Create new app"
        echo "   • Android: Play Console → Create new app"
        echo ""
        echo "2. ${CYAN}Submit First Build${NC}"
        echo "   cd mobile"
        echo "   eas submit --platform ios --latest"
        echo "   eas submit --platform android --latest"
        echo ""
        echo "3. ${CYAN}Set up TestFlight/Internal Testing${NC}"
        echo "   • iOS: Add testers in TestFlight"
        echo "   • Android: Set up internal testing track"
        echo ""
        echo "4. ${CYAN}Optional: Enable Automated Submission${NC}"
        echo "   • After apps exist in stores, re-run: ${GREEN}./scripts/dev-to-prod.sh${NC}"
        echo "   • Choose 'yes' for automated submission"
        echo "   • Add App Store Connect API Key & Play Console credentials"
        echo ""
        print_info "GitHub Actions will build automatically on git tag push (e.g., v1.0.0)"
    fi
else
    print_info "Skipping Expo/EAS configuration (not selected)"
fi

# ============================================================================
# GENERATE .ENV FILES
# ============================================================================

print_header "Generating .env Files"

print_info "Creating local environment files..."

# Frontend .env
if [ "$SETUP_FRONTEND" = true ]; then
    cat > "$ENV_FRONTEND" << EOF
# Supabase
NEXT_PUBLIC_SUPABASE_URL=${VARS[SUPABASE_URL]}
NEXT_PUBLIC_SUPABASE_ANON_KEY=${VARS[SUPABASE_PUBLISHABLE_KEY]}

EOF

if [ "$SETUP_SENTRY" = true ]; then
    cat >> "$ENV_FRONTEND" << EOF
# Sentry
NEXT_PUBLIC_SENTRY_DSN=${VARS[SENTRY_DSN_FRONTEND]}
EOF
    
    if [ -n "${VARS[SENTRY_AUTH_TOKEN]}" ]; then
        cat >> "$ENV_FRONTEND" << EOF
SENTRY_AUTH_TOKEN=${VARS[SENTRY_AUTH_TOKEN]}
EOF
    fi
    
    echo "" >> "$ENV_FRONTEND"
fi

if [ "$SETUP_POSTHOG" = true ]; then
    cat >> "$ENV_FRONTEND" << EOF
# PostHog
NEXT_PUBLIC_POSTHOG_KEY=${VARS[POSTHOG_KEY]}
NEXT_PUBLIC_POSTHOG_HOST=${VARS[POSTHOG_HOST]}

EOF
fi

    print_success "Created $ENV_FRONTEND"
else
    print_info "Skipping frontend .env generation (not selected)"
fi

# Mobile .env - copy from .env.example and fill in values
if [ "$SETUP_MOBILE" = true ]; then
    ENV_MOBILE_EXAMPLE="$PROJECT_ROOT/mobile/.env.example"
    
    print_step "Creating mobile/.env from .env.example..."
    cp "$ENV_MOBILE_EXAMPLE" "$ENV_MOBILE"
    
    # Replace values in the copied file
    sed -i '' "s|^EXPO_PUBLIC_SUPABASE_URL=.*|EXPO_PUBLIC_SUPABASE_URL=${VARS[SUPABASE_URL]}|" "$ENV_MOBILE"
    sed -i '' "s|^EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=.*|EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${VARS[SUPABASE_PUBLISHABLE_KEY]}|" "$ENV_MOBILE"
    
    # Fill in Sentry DSN if configured and line exists
    if [ "$SETUP_SENTRY" = true ] && [ -n "${VARS[SENTRY_DSN_MOBILE]}" ]; then
        if grep -q "^EXPO_PUBLIC_SENTRY_DSN=" "$ENV_MOBILE"; then
            sed -i '' "s|^EXPO_PUBLIC_SENTRY_DSN=.*|EXPO_PUBLIC_SENTRY_DSN=${VARS[SENTRY_DSN_MOBILE]}|" "$ENV_MOBILE"
        else
            echo "" >> "$ENV_MOBILE"
            echo "# Sentry" >> "$ENV_MOBILE"
            echo "EXPO_PUBLIC_SENTRY_DSN=${VARS[SENTRY_DSN_MOBILE]}" >> "$ENV_MOBILE"
        fi
    fi
    
    # Fill in PostHog keys if configured
    if [ "$SETUP_POSTHOG" = true ]; then
        sed -i '' "s|^EXPO_PUBLIC_POSTHOG_KEY=.*|EXPO_PUBLIC_POSTHOG_KEY=${VARS[POSTHOG_KEY]}|" "$ENV_MOBILE"
        sed -i '' "s|^EXPO_PUBLIC_POSTHOG_HOST=.*|EXPO_PUBLIC_POSTHOG_HOST=${VARS[POSTHOG_HOST]}|" "$ENV_MOBILE"
    fi
    
    print_success "Created $ENV_MOBILE from .env.example template"
fi

# Supabase Edge Functions .env - copy from .env.example and fill in values
ENV_SUPABASE_EXAMPLE="$PROJECT_ROOT/supabase/functions/.env.example"

print_step "Creating supabase/functions/.env from .env.example..."
cp "$ENV_SUPABASE_EXAMPLE" "$ENV_SUPABASE"

# Replace values in the copied file
sed -i '' "s|^PUBLIC_SUPABASE_URL=.*|PUBLIC_SUPABASE_URL=${VARS[SUPABASE_URL]}|" "$ENV_SUPABASE"

# Add SUPABASE_SERVICE_ROLE_KEY if not present
if ! grep -q "^SUPABASE_SERVICE_ROLE_KEY=" "$ENV_SUPABASE"; then
    echo "" >> "$ENV_SUPABASE"
    echo "# Service Role Key (for server-side operations)" >> "$ENV_SUPABASE"
    echo "SUPABASE_SERVICE_ROLE_KEY=${VARS[SUPABASE_SECRET_KEY]}" >> "$ENV_SUPABASE"
else
    sed -i '' "s|^SUPABASE_SERVICE_ROLE_KEY=.*|SUPABASE_SERVICE_ROLE_KEY=${VARS[SUPABASE_SECRET_KEY]}|" "$ENV_SUPABASE"
fi

# Fill in Sentry DSN if configured
if [ "$SETUP_SENTRY" = true ] && [ -n "${VARS[SENTRY_DSN_FUNCTIONS]}" ]; then
    sed -i '' "s|^SENTRY_DSN=.*|SENTRY_DSN=${VARS[SENTRY_DSN_FUNCTIONS]}|" "$ENV_SUPABASE"
fi

# Fill in AI API Keys if configured
if [ -n "${VARS[OPENAI_API_KEY]}" ]; then
    sed -i '' "s|^OPENAI_API_KEY=.*|OPENAI_API_KEY=${VARS[OPENAI_API_KEY]}|" "$ENV_SUPABASE"
fi
if [ -n "${VARS[ANTHROPIC_API_KEY]}" ]; then
    sed -i '' "s|^ANTHROPIC_API_KEY=.*|ANTHROPIC_API_KEY=${VARS[ANTHROPIC_API_KEY]}|" "$ENV_SUPABASE"
fi
if [ -n "${VARS[GOOGLE_AI_API_KEY]}" ]; then
    sed -i '' "s|^GOOGLE_AI_API_KEY=.*|GOOGLE_AI_API_KEY=${VARS[GOOGLE_AI_API_KEY]}|" "$ENV_SUPABASE"
fi

# Fill in Langfuse keys if configured
if [ "$SETUP_LANGFUSE" = true ]; then
    sed -i '' "s|^LANGFUSE_PUBLIC_KEY=.*|LANGFUSE_PUBLIC_KEY=${VARS[LANGFUSE_PUBLIC_KEY]}|" "$ENV_SUPABASE"
    sed -i '' "s|^LANGFUSE_SECRET_KEY=.*|LANGFUSE_SECRET_KEY=${VARS[LANGFUSE_SECRET_KEY]}|" "$ENV_SUPABASE"
    sed -i '' "s|^LANGFUSE_HOST=.*|LANGFUSE_HOST=${VARS[LANGFUSE_HOST]}|" "$ENV_SUPABASE"
fi

print_success "Created $ENV_SUPABASE from .env.example template"

# Trigger.dev .env - copy from .env.example and fill in values
if [ "$SETUP_TRIGGER" = true ]; then
    ENV_TRIGGER_EXAMPLE="$PROJECT_ROOT/trigger/.env.example"
    
    print_step "Creating trigger/.env from .env.example..."
    cp "$ENV_TRIGGER_EXAMPLE" "$ENV_TRIGGER"
    
    # Replace values in the copied file
    sed -i '' "s|^TRIGGER_SECRET_KEY=.*|TRIGGER_SECRET_KEY=${VARS[TRIGGER_SECRET_KEY]}|" "$ENV_TRIGGER"
    sed -i '' "s|^SUPABASE_URL=.*|SUPABASE_URL=${VARS[SUPABASE_URL]}|" "$ENV_TRIGGER"
    sed -i '' "s|^SUPABASE_SERVICE_ROLE_KEY=.*|SUPABASE_SERVICE_ROLE_KEY=${VARS[SUPABASE_SECRET_KEY]}|" "$ENV_TRIGGER"
    
    # Add TRIGGER_PROJECT_REF if not present
    if ! grep -q "^TRIGGER_PROJECT_REF=" "$ENV_TRIGGER"; then
        sed -i '' "s|^TRIGGER_SECRET_KEY=|TRIGGER_PROJECT_REF=${VARS[TRIGGER_PROJECT_REF]}\nTRIGGER_SECRET_KEY=|" "$ENV_TRIGGER"
    else
        sed -i '' "s|^TRIGGER_PROJECT_REF=.*|TRIGGER_PROJECT_REF=${VARS[TRIGGER_PROJECT_REF]}|" "$ENV_TRIGGER"
    fi
    
    # Fill in Sentry DSN if configured
    if [ "$SETUP_SENTRY" = true ] && [ -n "${VARS[SENTRY_DSN_TRIGGER]}" ]; then
        sed -i '' "s|^SENTRY_DSN=.*|SENTRY_DSN=${VARS[SENTRY_DSN_TRIGGER]}|" "$ENV_TRIGGER"
    fi
    
    print_success "Created $ENV_TRIGGER from .env.example template"
fi

# ============================================================================
# GITHUB ACTIONS SETUP
# ============================================================================

print_header "Setting Up Secrets for CI/CD and Services"

if [ "$SETUP_FRONTEND" = true ] || [ "$SETUP_MOBILE" = true ]; then
    
    # Generate GitHub Actions .env file (proper .env format, not commands)
    cat > "$ENV_GITHUB" << EOF
# GitHub Actions Secrets
# Add these to: GitHub → Repository → Settings → Secrets and variables → Actions
# You can use GitHub CLI: gh secret set SECRET_NAME --body 'value'

# ============================================================================
# SUPABASE (Required for all deployments)
# ============================================================================
SUPABASE_ACCESS_TOKEN=${VARS[SUPABASE_ACCESS_TOKEN]}
SUPABASE_PROJECT_ID=${VARS[SUPABASE_PROJECT_ID]}

EOF
    
    if [ "$SETUP_FRONTEND" = true ]; then
        cat >> "$ENV_GITHUB" << EOF
# ============================================================================
# VERCEL (Frontend deployment)
# ============================================================================
VERCEL_TOKEN=${VARS[VERCEL_TOKEN]}
VERCEL_ORG_ID=${VARS[VERCEL_ORG_ID]}
VERCEL_PROJECT_ID=${VARS[VERCEL_PROJECT_ID]}

EOF
    fi
    
    if [ "$SETUP_MOBILE" = true ]; then
        cat >> "$ENV_GITHUB" << EOF
# ============================================================================
# EXPO (Mobile deployment)
# ============================================================================
EXPO_TOKEN=${VARS[EXPO_TOKEN]}

EOF
        
        if [ "$SETUP_MOBILE_SUBMIT" = true ]; then
            cat >> "$ENV_GITHUB" << EOF
# ----------------------------------------------------------------------------
# OPTIONAL: App Store Submission (for auto-submit)
# ----------------------------------------------------------------------------
# Without these, builds complete but you manually run: eas submit

EOF
            
            if [ -n "${VARS[APPLE_API_KEY_ID]}" ]; then
                cat >> "$ENV_GITHUB" << EOF
# iOS App Store Connect
APPLE_API_KEY_P8=${VARS[APPLE_API_KEY_P8]}
APPLE_API_KEY_ID=${VARS[APPLE_API_KEY_ID]}
APPLE_API_KEY_ISSUER=${VARS[APPLE_API_KEY_ISSUER]}

EOF
            fi
            
            if [ -n "${VARS[GOOGLE_SERVICES_JSON]}" ]; then
                cat >> "$ENV_GITHUB" << EOF
# Android Google Play
GOOGLE_SERVICES_JSON=${VARS[GOOGLE_SERVICES_JSON]}

EOF
            fi
        fi
    fi
    
    cat >> "$ENV_GITHUB" << EOF
# ============================================================================
# HOW TO ADD TO GITHUB ACTIONS
# ============================================================================
# Option 1: GitHub CLI (recommended)
#   gh secret set SUPABASE_ACCESS_TOKEN
#   gh secret set SUPABASE_PROJECT_ID
EOF
    
    if [ "$SETUP_FRONTEND" = true ]; then
        cat >> "$ENV_GITHUB" << EOF
#   gh secret set VERCEL_TOKEN
#   gh secret set VERCEL_ORG_ID
#   gh secret set VERCEL_PROJECT_ID
EOF
    fi
    
    if [ "$SETUP_MOBILE" = true ]; then
        cat >> "$ENV_GITHUB" << EOF
#   gh secret set EXPO_TOKEN
EOF
        
        if [ "$SETUP_MOBILE_SUBMIT" = true ]; then
            if [ -n "${VARS[APPLE_API_KEY_ID]}" ]; then
                cat >> "$ENV_GITHUB" << EOF
#   gh secret set APPLE_API_KEY_P8
#   gh secret set APPLE_API_KEY_ID
#   gh secret set APPLE_API_KEY_ISSUER
EOF
            fi
            
            if [ -n "${VARS[GOOGLE_SERVICES_JSON]}" ]; then
                cat >> "$ENV_GITHUB" << EOF
#   gh secret set GOOGLE_SERVICES_JSON
EOF
            fi
        fi
    fi
    
    cat >> "$ENV_GITHUB" << EOF
#
# Option 2: GitHub Web UI
#   1. Go to: GitHub → Repository → Settings
#   2. Secrets and variables → Actions
#   3. Click "New repository secret"
#   4. Copy values from this file

# Verify: gh secret list
EOF
    
fi

# ============================================================================
# NEXT STEPS - INTERACTIVE SETUP
# ============================================================================

print_header "NEXT STEPS"

echo ""
print_success "Configuration complete! Generated files:"
echo ""
[ "$SETUP_FRONTEND" = true ] && echo "  • frontend/.env"
[ "$SETUP_MOBILE" = true ] && echo "  • mobile/.env"
echo "  • supabase/functions/.env"
[ "$SETUP_TRIGGER" = true ] && echo "  • trigger/.env"
if [ "$SETUP_FRONTEND" = true ] || [ "$SETUP_MOBILE" = true ]; then
    echo "  • .github/workflows/.env"
fi
[ "$SETUP_MOBILE" = true ] && echo "  • mobile/eas.json"
echo "  • supabase/config.prod.toml"
echo ""

print_info "Let's configure secrets in each service (step by step)"
echo ""

# ============================================================================
# STEP 1: GitHub Actions Secrets
# ============================================================================

if [ "$SETUP_FRONTEND" = true ] || [ "$SETUP_MOBILE" = true ]; then
    print_header "Step 1: Configure GitHub Actions Secrets"
    
    echo ""
    echo -e "${CYAN}Open: GitHub → Repository → Settings → Secrets and variables → Actions${NC}"
    echo ""
    echo "Quick setup with GitHub CLI:"
    echo -e "  ${DIM}cd $PROJECT_ROOT${NC}"
    echo -e "  ${DIM}cat .github/workflows/.env | grep -v '^#' | grep '=' | while IFS='=' read -r key value; do${NC}"
    echo -e "  ${DIM}  gh secret set \"\$key\" --body \"\$value\"${NC}"
    echo -e "  ${DIM}done${NC}"
    echo ""
    echo "Or copy manually from: ${CYAN}.github/workflows/.env${NC}"
    echo ""
    
    echo -e "${YELLOW}Press Enter after you've configured GitHub Actions secrets...${NC}"
    read "dummy?Press Enter: "
    print_success "GitHub Actions secrets configured!"
    echo ""
fi

# ============================================================================
# STEP 2: Supabase Secrets
# ============================================================================

print_header "Step 2: Configure Supabase Edge Functions Secrets"

echo ""
echo -e "${CYAN}Open: https://supabase.com/dashboard/project/${VARS[SUPABASE_PROJECT_ID]}/settings/functions${NC}"
echo ""
echo "Quick setup with Supabase CLI:"
echo -e "  ${DIM}cd supabase${NC}"
echo -e "  ${DIM}cat functions/.env | grep -v '^#' | grep '=' | while IFS='=' read -r key value; do${NC}"
echo -e "  ${DIM}  supabase secrets set \"\$key\"=\"\$value\"${NC}"
echo -e "  ${DIM}done${NC}"
echo ""
echo "Or copy manually from: ${CYAN}supabase/functions/.env${NC}"
echo ""

echo -e "${YELLOW}Press Enter after you've configured Supabase secrets...${NC}"
read "dummy?Press Enter: "
print_success "Supabase secrets configured!"
echo ""

# ============================================================================
# STEP 3: Vercel Environment Variables
# ============================================================================

if [ "$SETUP_FRONTEND" = true ]; then
    print_header "Step 3: Configure Vercel Environment Variables"
    
    echo ""
    echo -e "${CYAN}Open: Vercel Dashboard → Project Settings → Environment Variables${NC}"
    echo ""
    echo "Copy all variables from: ${CYAN}frontend/.env${NC}"
    echo "Set each variable for 'Production' environment"
    echo ""
    
    echo -e "${YELLOW}Press Enter after you've configured Vercel environment variables...${NC}"
    read "dummy?Press Enter: "
    print_success "Vercel environment variables configured!"
    echo ""
fi

# ============================================================================
# STEP 4: Trigger.dev Environment Variables
# ============================================================================

if [ "$SETUP_TRIGGER" = true ]; then
    STEP_NUM=4
    [ "$SETUP_FRONTEND" = false ] && STEP_NUM=3
    
    print_header "Step $STEP_NUM: Configure Trigger.dev Environment Variables"
    
    echo ""
    echo -e "${CYAN}Open: https://cloud.trigger.dev → Project → Environment Variables${NC}"
    echo ""
    echo "Copy all variables from: ${CYAN}trigger/.env${NC}"
    echo "Set each variable for 'Production' environment"
    echo ""
    
    echo -e "${YELLOW}Press Enter after you've configured Trigger.dev environment variables...${NC}"
    read "dummy?Press Enter: "
    print_success "Trigger.dev environment variables configured!"
    echo ""
fi

# ============================================================================
# DEPLOYMENT STEPS
# ============================================================================

print_header "Ready for First Deployment!"

echo ""
print_info "Now let's do a manual deployment to verify everything works"
echo ""

# Supabase Deployment
echo -e "${BOLD}${CYAN}Deploy Supabase:${NC}"
echo -e "  ${DIM}cd supabase${NC}"
echo -e "  ${DIM}supabase link --project-ref ${VARS[SUPABASE_PROJECT_ID]}${NC}"
echo -e "  ${DIM}supabase db push${NC}"
echo -e "  ${DIM}supabase functions deploy${NC}"
echo ""

echo -e "${YELLOW}Press Enter after Supabase deployment completes...${NC}"
read "dummy?Press Enter: "
print_success "Supabase deployed!"
echo ""

# Frontend Deployment
if [ "$SETUP_FRONTEND" = true ]; then
    echo -e "${BOLD}${CYAN}Deploy Frontend:${NC}"
    echo -e "  ${DIM}cd frontend${NC}"
    echo -e "  ${DIM}npx vercel --prod${NC}"
    echo ""
    
    echo -e "${YELLOW}Press Enter after Frontend deployment completes...${NC}"
    read "dummy?Press Enter: "
    print_success "Frontend deployed!"
    echo ""
fi

# Mobile Build
if [ "$SETUP_MOBILE" = true ]; then
    echo -e "${BOLD}${CYAN}Build Mobile Apps (First Time):${NC}"
    echo ""
    print_warning "Before building, create app listings:"
    echo "  • iOS: https://appstoreconnect.apple.com"
    echo "  • Android: https://play.google.com/console"
    echo ""
    
    echo -e "${YELLOW}Press Enter when app listings are created...${NC}"
    read "dummy?Press Enter: "
    
    echo ""
    echo "Now build the apps:"
    echo -e "  ${DIM}cd mobile${NC}"
    echo -e "  ${DIM}npx eas-cli build --platform ios --profile production${NC}"
    echo -e "  ${DIM}npx eas-cli build --platform android --profile production${NC}"
    echo ""
    print_info "Builds will take 15-30 minutes..."
    echo ""
    
    echo -e "${YELLOW}Press Enter after builds complete...${NC}"
    read "dummy?Press Enter: "
    print_success "Mobile apps built!"
    echo ""
    
    echo -e "${BOLD}${CYAN}Submit to App Stores:${NC}"
    echo -e "  ${DIM}cd mobile${NC}"
    echo -e "  ${DIM}npx eas-cli submit --platform ios${NC}"
    echo -e "  ${DIM}npx eas-cli submit --platform android${NC}"
    echo ""
    
    echo -e "${YELLOW}Press Enter after submission completes...${NC}"
    read "dummy?Press Enter: "
    print_success "Mobile apps submitted!"
    echo ""
fi

# Trigger.dev Deployment
if [ "$SETUP_TRIGGER" = true ]; then
    echo -e "${BOLD}${CYAN}Deploy Trigger.dev:${NC}"
    echo -e "  ${DIM}cd trigger${NC}"
    echo -e "  ${DIM}npx trigger.dev@latest deploy${NC}"
    echo ""
    
    echo -e "${YELLOW}Press Enter after Trigger.dev deployment completes...${NC}"
    read "dummy?Press Enter: "
    print_success "Trigger.dev deployed!"
    echo ""
fi

# ============================================================================
# AUTOMATED DEPLOYMENTS
# ============================================================================

print_header "Enable Automated Deployments"

echo ""
print_info "Now that manual deployment works, let's enable automation"
echo ""

echo -e "${BOLD}${CYAN}Commit Configuration:${NC}"
echo -e "  ${DIM}git add .${NC}"
echo -e "  ${DIM}git commit -m \"chore: production configuration\"${NC}"
echo -e "  ${DIM}git push${NC}"
echo ""

echo -e "${YELLOW}Press Enter after pushing to git...${NC}"
read "dummy?Press Enter: "

if [ "$SETUP_FRONTEND" = true ] || [ "$SETUP_MOBILE" = true ]; then
    echo ""
    print_success "Ready for automated deployments!"
    echo ""
    echo -e "${BOLD}${CYAN}From now on, deploy with git tags:${NC}"
    echo -e "  ${DIM}git tag v1.0.0${NC}"
    echo -e "  ${DIM}git push --tags${NC}"
    echo ""
    echo "This will trigger GitHub Actions to:"
    [ "$SETUP_FRONTEND" = true ] && echo "  • Deploy frontend automatically"
    [ "$SETUP_MOBILE" = true ] && echo "  • Build mobile apps automatically (~2-3 min)"
    echo ""
fi

# ============================================================================
# FINAL SUMMARY
# ============================================================================

print_header "Setup Complete! 🎉"

echo ""
echo -e "${BOLD}${GREEN}Your Ongoing Workflow:${NC}"
echo ""
echo "  ${CYAN}Development:${NC}"
echo "    1. Work on feature branch"
echo "    2. Test locally with .env files"
echo "    3. Create PR → CI checks run automatically"
echo ""
echo "  ${CYAN}Production Release:${NC}"
echo "    1. Merge to main"
echo "    2. Create version tag: ${DIM}git tag v1.0.1${NC}"
echo "    3. Push tag: ${DIM}git push --tags${NC}"
echo "    4. GitHub Actions automatically deploys!"
if [ "$SETUP_MOBILE" = true ] && [ "$SETUP_MOBILE_SUBMIT" = false ]; then
    echo "    5. Submit mobile manually: ${DIM}eas submit --platform ios/android --latest${NC}"
fi
echo ""

echo -e "${BOLD}${YELLOW}═══════════════════════════════════════════════════════════════${NC}"
echo ""
echo "  ${GREEN}✓${NC} All services configured"
echo "  ${GREEN}✓${NC} First deployment completed"
echo "  ${GREEN}✓${NC} Automated CI/CD enabled"
echo ""
echo "  ${CYAN}→${NC} Your production environment is ready!"
echo ""
echo -e "${BOLD}${YELLOW}═══════════════════════════════════════════════════════════════${NC}"
echo ""
if [ "$SETUP_FRONTEND" = true ]; then
    echo "     • Vercel: Project Settings → Environment Variables"
fi
if [ "$SETUP_TRIGGER" = true ]; then
    echo "     • Trigger.dev: Project → Environment Variables"
fi
echo "  3. Do manual first deployments (see commands above)"
echo "  4. Test CI/CD with a git tag:"
echo "     git tag v0.0.1-test -m 'Test deployment'"
echo "     git push origin v0.0.1-test"
if [ "$SETUP_MOBILE" = true ]; then
    echo ""
    echo "  Mobile workflow:"
    echo "  • Builds: Automatic on tag push (~2-3 min GitHub Actions)"
    if [ "$SETUP_MOBILE_SUBMIT" = true ]; then
        echo "  • Submit: Via GitHub Actions → Submit Mobile workflow"
        echo "           or: eas submit --platform ios/android --latest"
    else
        echo "  • Submit: Via CLI: eas submit --platform ios/android --latest"
        echo "           (GitHub Actions submit requires credentials)"
    fi
fi
echo ""

echo -e "${BLUE}${INFO} For detailed deployment guide, see: dev-to-prod.md${NC}"
echo ""

# Clean up cache on successful completion
cleanup_cache

print_success "All done! Your production environment is configured."

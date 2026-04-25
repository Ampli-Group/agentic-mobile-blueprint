#!/bin/bash
set -e

echo "⚙️  Configuring environment variables for local development..."
echo ""

# --- Generate supabase/config.toml from template ---

if [ -f ".env" ]; then
  set -a
  source .env
  set +a
fi

TEMPLATE="supabase/config.template.toml"
OUTPUT="supabase/config.toml"

if [ ! -f "$TEMPLATE" ]; then
  echo "❌ Template not found: $TEMPLATE"
  exit 1
fi

cp "$TEMPLATE" "$OUTPUT"
echo "✓ Generated $OUTPUT"
echo ""

# Check if Supabase is running
if ! supabase status &> /dev/null; then
  echo "✓ Supabase config generated. Start Supabase with: mise run supabase"
  exit 0
fi

# Detect local IP address (for mobile access)
detect_local_ip() {
  # Try different methods based on OS
  if [[ "$OSTYPE" == "darwin"* ]]; then
    # macOS
    LOCAL_IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo "")
  elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
    # Linux
    LOCAL_IP=$(hostname -I | awk '{print $1}' 2>/dev/null || echo "")
  else
    LOCAL_IP=""
  fi
  
  if [ -z "$LOCAL_IP" ]; then
    echo "⚠️  Could not auto-detect local IP address"
    echo "   Please enter your local IP address manually (e.g., 192.168.1.100):"
    read -r LOCAL_IP
  fi
  
  echo "$LOCAL_IP"
}

# Get local IP for mobile
LOCAL_IP=$(detect_local_ip)
echo "📱 Detected local IP: $LOCAL_IP (for mobile access)"

# Get Supabase credentials from status
echo "🔍 Fetching Supabase credentials..."
SUPABASE_STATUS=$(supabase status)

# Parse Project URL - extract value from table row using │ as field separator
SUPABASE_URL_LOCALHOST=$(echo "$SUPABASE_STATUS" | grep "^│ Project URL" | awk -F'│' '{print $3}' | xargs)

# Parse Publishable key - extract value from table row using │ as field separator
SUPABASE_PUBLISHABLE_KEY=$(echo "$SUPABASE_STATUS" | grep "^│ Publishable" | awk -F'│' '{print $3}' | xargs)

# Parse Secret key (Service Role) - extract value from Authentication Keys section
# Match "│ Secret │" (not "│ Secret Key │" from Storage section)
SUPABASE_SERVICE_ROLE_KEY=$(echo "$SUPABASE_STATUS" | grep "^│ Secret[[:space:]]*│" | grep -v "Secret Key" | awk -F'│' '{print $3}' | xargs)

SUPABASE_URL_MOBILE="http://${LOCAL_IP}:54321"

# Validate we got the keys
if [ -z "$SUPABASE_PUBLISHABLE_KEY" ] || [ -z "$SUPABASE_URL_LOCALHOST" ]; then
  echo "❌ Could not retrieve Supabase credentials"
  echo "   SUPABASE_URL_LOCALHOST: ${SUPABASE_URL_LOCALHOST:-empty}"
  echo "   SUPABASE_PUBLISHABLE_KEY: ${SUPABASE_PUBLISHABLE_KEY:-empty}"
  exit 1
fi

echo "✓ Retrieved Supabase credentials"
echo ""

# Helper function for cross-platform sed in-place editing
sed_inplace() {
  if [[ "$OSTYPE" == "darwin"* ]]; then
    sed -i '' "$@"
  else
    sed -i "$@"
  fi
}

# Helper function to update Supabase keys in .env.local
update_env_file() {
  local file_path=$1
  local example_path=$2
  local url_key=$3
  local url_value=$4
  local key_key=$5
  local key_value=$6
  
  # Create file from example if it doesn't exist
  if [ ! -f "$file_path" ]; then
    if [ ! -f "$example_path" ]; then
      echo "❌ $example_path not found"
      exit 1
    fi
    cp "$example_path" "$file_path"
  fi
  
  # Check that example file exists
  if [ ! -f "$example_path" ]; then
    echo "❌ $example_path not found"
    exit 1
  fi
  
  # Escape values for sed
  local url_escaped=$(echo "$url_value" | sed 's/[\/&]/\\&/g')
  local key_escaped=$(echo "$key_value" | sed 's/[\/&]/\\&/g')
  
  # Only update keys that exist in the example file
  if grep -q "^${url_key}=" "$example_path"; then
    if grep -q "^${url_key}=" "$file_path"; then
      # Key exists in both, update it
      sed_inplace "s|^${url_key}=.*|${url_key}=${url_escaped}|" "$file_path"
    else
      # Key exists in example but not in local, add it
      echo "${url_key}=${url_escaped}" >> "$file_path"
    fi
  fi
  
  if grep -q "^${key_key}=" "$example_path"; then
    if grep -q "^${key_key}=" "$file_path"; then
      # Key exists in both, update it
      sed_inplace "s|^${key_key}=.*|${key_key}=${key_escaped}|" "$file_path"
    else
      # Key exists in example but not in local, add it
      echo "${key_key}=${key_escaped}" >> "$file_path"
    fi
  fi
}

# Configure mobile/.env.local
update_env_file "mobile/.env.local" "mobile/.env.example" \
  "EXPO_PUBLIC_SUPABASE_URL" "$SUPABASE_URL_MOBILE" \
  "EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY" "$SUPABASE_PUBLISHABLE_KEY"
echo "✓ Updated mobile/.env.local with IP: $LOCAL_IP"

# Configure frontend/.env.local (Next.js uses NEXT_PUBLIC_ prefix)
update_env_file "frontend/.env.local" "frontend/.env.example" \
  "NEXT_PUBLIC_SUPABASE_URL" "$SUPABASE_URL_LOCALHOST" \
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" "$SUPABASE_PUBLISHABLE_KEY"
echo "✓ Updated frontend/.env.local"

# Configure supabase/functions/.env.local
# Update SUPABASE_URL
update_env_file "supabase/functions/.env.local" "supabase/functions/.env.example" \
  "SUPABASE_URL" "$SUPABASE_URL_LOCALHOST" \
  "SUPABASE_PUBLISHABLE_KEY" "$SUPABASE_PUBLISHABLE_KEY"

# Also update PUBLIC_SUPABASE_URL if it exists in example file
if [ -f "supabase/functions/.env.example" ] && grep -q "^PUBLIC_SUPABASE_URL=" "supabase/functions/.env.example"; then
  if [ -f "supabase/functions/.env.local" ]; then
    SUPABASE_URL_LOCALHOST_ESCAPED=$(echo "$SUPABASE_URL_LOCALHOST" | sed 's/[\/&]/\\&/g')
    if grep -q "^PUBLIC_SUPABASE_URL=" "supabase/functions/.env.local"; then
      sed_inplace "s|^PUBLIC_SUPABASE_URL=.*|PUBLIC_SUPABASE_URL=${SUPABASE_URL_LOCALHOST_ESCAPED}|" "supabase/functions/.env.local"
    else
      echo "PUBLIC_SUPABASE_URL=${SUPABASE_URL_LOCALHOST}" >> "supabase/functions/.env.local"
    fi
  fi
fi
echo "✓ Updated supabase/functions/.env.local"

# Configure trigger/.env.local
update_env_file "trigger/.env.local" "trigger/.env.example" \
  "SUPABASE_URL" "$SUPABASE_URL_LOCALHOST" \
  "SUPABASE_SERVICE_ROLE_KEY" "$SUPABASE_SERVICE_ROLE_KEY"
echo "✓ Updated trigger/.env.local"

echo ""
echo "✓ Configuration complete"
echo ""
echo "📝 Summary:"
echo "   • Mobile:    Uses $SUPABASE_URL_MOBILE (host IP for simulator access)"
echo "   • Frontend:  Uses $SUPABASE_URL_LOCALHOST"
echo "   • Functions: Uses $SUPABASE_URL_LOCALHOST"
echo "   • Trigger:   Uses $SUPABASE_URL_LOCALHOST"
echo ""
echo "   All files updated with current Supabase Publishable key"
echo "   Edit .env.local files to add optional API keys (Sentry, PostHog, AI, etc.)"
echo ""
echo "💡 Note: Run 'mise run configure' again if your IP changes or Supabase restarts"

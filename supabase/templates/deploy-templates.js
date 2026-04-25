#!/usr/bin/env node

/**
 * Deploy email templates to Supabase production
 * 
 * Usage: node deploy-templates.js
 * 
 * Required environment variables:
 * - SUPABASE_PROJECT_REF: Your Supabase project reference ID
 * - SUPABASE_ACCESS_TOKEN: Your Supabase personal access token
 */

const fs = require('fs');
const path = require('path');

const PROJECT_REF = process.env.SUPABASE_PROJECT_REF;
const ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN;

if (!PROJECT_REF) {
  console.error('❌ Error: SUPABASE_PROJECT_REF environment variable is required');
  process.exit(1);
}

if (!ACCESS_TOKEN) {
  console.error('❌ Error: SUPABASE_ACCESS_TOKEN environment variable is required');
  process.exit(1);
}

// Subject line mappings (customize these)
const subjects = {
  'recovery': 'Reset your password',
  'confirmation': 'Confirm your email',
  'magic_link': 'Your magic link',
  'invite': 'You have been invited',
  'email_change': 'Confirm email change',
};

// Discover all templates in the emails folder
function discoverTemplates() {
  const emailsDir = path.join(__dirname, 'emails');
  
  if (!fs.existsSync(emailsDir)) {
    console.error(`❌ Error: emails directory not found at ${emailsDir}`);
    process.exit(1);
  }

  const files = fs.readdirSync(emailsDir);
  const templates = {};

  for (const file of files) {
    if (file.endsWith('.html')) {
      const templateName = file.replace('.html', '');
      templates[templateName] = {
        file: file,
        subject: subjects[templateName] || `${templateName.charAt(0).toUpperCase() + templateName.slice(1)}`
      };
    }
  }

  return templates;
}

async function deployTemplate(type, config) {
  const filePath = path.join(__dirname, 'emails', config.file);
  const content = fs.readFileSync(filePath, 'utf8');
  
  console.log(`📧 Deploying ${type} template...`);
  
  try {
    const response = await fetch(
      `https://api.supabase.com/v1/projects/${PROJECT_REF}/config/auth`,
      {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          [`MAILER_TEMPLATES_${type.toUpperCase()}`]: content,
          [`MAILER_SUBJECTS_${type.toUpperCase()}`]: config.subject,
        }),
      }
    );
    
    if (!response.ok) {
      const error = await response.text();
      throw new Error(`HTTP ${response.status}: ${error}`);
    }
    
    console.log(`✅ ${type} template deployed successfully (subject: "${config.subject}")`);
  } catch (error) {
    console.error(`❌ Failed to deploy ${type} template:`, error.message);
    throw error;
  }
}

async function deployAllTemplates() {
  console.log('🚀 Starting email template deployment...\n');
  console.log(`Project: ${PROJECT_REF}\n`);
  
  const templates = discoverTemplates();
  const templateCount = Object.keys(templates).length;
  
  if (templateCount === 0) {
    console.warn('⚠️  No email templates found in emails/ directory');
    process.exit(0);
  }
  
  console.log(`📁 Found ${templateCount} template(s): ${Object.keys(templates).join(', ')}\n`);
  
  try {
    for (const [type, config] of Object.entries(templates)) {
      await deployTemplate(type, config);
    }
    
    console.log('\n✨ All email templates deployed successfully!');
    console.log(`\n📊 View in dashboard: https://supabase.com/dashboard/project/${PROJECT_REF}/auth/templates`);
  } catch (error) {
    console.error('\n❌ Deployment failed');
    process.exit(1);
  }
}

// Run deployment
deployAllTemplates();

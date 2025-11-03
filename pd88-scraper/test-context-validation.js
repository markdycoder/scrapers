/**
 * Test script to verify context validation works
 * Simulates closed context and verifies recovery
 */

const { chromium } = require('playwright');

async function testContextValidation() {
  console.log('🧪 Testing context validation...\n');
  
  // Create browser
  console.log('1. Creating browser...');
  const browser = await chromium.launch({ headless: true });
  console.log('✅ Browser created\n');
  
  // Create context
  console.log('2. Creating context...');
  let context = await browser.newContext();
  console.log('✅ Context created\n');
  
  // Verify context works
  console.log('3. Testing context.pages() on valid context...');
  try {
    const pages = await context.pages();
    console.log(`✅ Context is valid (${pages.length} pages)\n`);
  } catch (error) {
    console.log(`❌ Context validation failed: ${error.message}\n`);
  }
  
  // Close context
  console.log('4. Closing context...');
  await context.close();
  console.log('✅ Context closed\n');
  
  // Try to use closed context
  console.log('5. Testing context.pages() on closed context...');
  try {
    await context.pages();
    console.log('❌ ERROR: Should have thrown!\n');
  } catch (error) {
    console.log(`✅ Correctly threw error: "${error.message}"\n`);
  }
  
  // Simulate recovery
  console.log('6. Simulating recovery: creating new context...');
  context = await browser.newContext();
  console.log('✅ New context created\n');
  
  // Verify new context works
  console.log('7. Testing new context.pages()...');
  try {
    const pages = await context.pages();
    console.log(`✅ New context is valid (${pages.length} pages)\n`);
  } catch (error) {
    console.log(`❌ New context validation failed: ${error.message}\n`);
  }
  
  // Cleanup
  console.log('8. Cleaning up...');
  await browser.close();
  console.log('✅ Browser closed\n');
  
  console.log('✅ Test completed successfully!');
}

testContextValidation().catch(error => {
  console.error('❌ Test failed:', error);
  process.exit(1);
});

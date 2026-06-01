import pg from "pg";

const client = new pg.Client({
  host: "localhost",
  port: 5432,
  database: "yume_scraper_dev",
  user: "postgres",
  password: "",
});

async function checkColumns() {
  try {
    await client.connect();
    console.log("✅ Connected to database\n");

    // Check betlist_records columns
    const res = await client.query(`
      SELECT column_name, data_type, character_maximum_length 
      FROM information_schema.columns 
      WHERE table_name='betlist_records' 
      ORDER BY ordinal_position
    `);

    console.log("📊 betlist_records columns:");
    res.rows.forEach((col) => {
      const type = col.character_maximum_length
        ? `${col.data_type}(${col.character_maximum_length})`
        : col.data_type;
      console.log(`   ${col.column_name}: ${type}`);
    });

    // Check constraints
    const constraints = await client.query(`
      SELECT constraint_name, constraint_type 
      FROM information_schema.table_constraints 
      WHERE table_name='betlist_records'
    `);

    console.log("\n🔒 Constraints:");
    constraints.rows.forEach((c) => {
      console.log(`   ${c.constraint_name}: ${c.constraint_type}`);
    });
  } catch (error) {
    console.error("❌ Error:", error.message);
  } finally {
    await client.end();
  }
}

checkColumns();

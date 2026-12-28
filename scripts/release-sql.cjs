// Pure assembly for review. No network or database connection.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { createHash } = require('node:crypto');

function releaseSQL() {
  return ['report-privacy', 'provider_workspace', 'provider_connections', 'account_settings', 'delivery-claims', 'launch-permissions']
    .map((name) => {
      let sql = readFileSync(join(__dirname, '../supabase/ops', name + '.sql'), 'utf8');
      if (name === 'provider_connections') {
        // The original standalone patch includes its own transaction.
        if (!/^begin;$/m.test(sql) || !/\ncommit;\s*$/.test(sql)) throw Error('Review connection boundaries');
        sql = sql.replace(/^begin;$/m, '').replace(/\ncommit;\s*$/, '\n');
      }
      if (/^\s*(begin|commit|rollback|end)\s*;\s*$/im.test(sql.replace(/\$\$[\s\S]*?\$\$/g,'')))
        throw Error('Unexpected transaction boundary in ' + name);
      return '-- ' + name + '.sql\n' + sql.trimEnd() + '\n';
    }).join('\n');
}
module.exports = releaseSQL;
if (require.main === module) {
  const sql = releaseSQL();
  console.error('Migration body SHA256 ' + createHash('sha256').update(sql).digest('hex'));
  process.stdout.write(sql);
}

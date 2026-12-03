// Licença do Meu Púlpito / Igrejas ligada à conta do app (Painel Araújo Tech).
// Uso: npx tsx --conditions=react-server --tsconfig tsconfig.json tests/unit/pulpito.test.mts
const { pulpitoLicKey, mapCentral } = await import("../../lib/connectors/central");
let ok = 0, total = 0;
function check(name: string, got: unknown, want: unknown) {
  total++; const pass = JSON.stringify(got) === JSON.stringify(want); if (pass) ok++;
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${pass ? "" : ` → veio ${JSON.stringify(got)}, esperado ${JSON.stringify(want)}`}`);
}
// mesmo valor que o app calcula (SHA-256 do e-mail em minúsculas, 24 primeiros caracteres)
check("chave igual à do app", pulpitoLicKey("pastor@exemplo.com"), "mp-1ce76be3da1362f29f527826");
check("maiúsculas e espaços não mudam a chave", pulpitoLicKey("  Pastor@Exemplo.COM "), "mp-1ce76be3da1362f29f527826");
check("e-mail inválido não gera chave", [pulpitoLicKey(""), pulpitoLicKey("pastor")], [null, null]);
const plans = [{ id: "mp", n: "Premium", price: 60000, sys: "pulpito" }];
check("Central: Púlpito ligado traz a licença da conta", mapCentral({ id: "pulpito-x", sys: "pulpito", name: "X", plan: "mp", lic: "mp-1ce76be3da1362f29f527826" }, plans)?.linkRef, "mp-1ce76be3da1362f29f527826");
check("Central: Púlpito sem conta ligada fica sem", mapCentral({ id: "pulpito-y", sys: "pulpito", name: "Y", plan: "mp", lic: "pastor-y" }, plans)?.linkRef, undefined);
check("Central: outros sistemas não usam", mapCentral({ id: "agenda-z", sys: "agenda", name: "Z", lic: "mp-1ce76be3da1362f29f527826" }, plans)?.linkRef, undefined);
console.log(`\n${ok}/${total} ok`);
if (ok !== total) process.exit(1);

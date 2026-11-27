# Modelos de e-mail do Supabase

Supabase > **Authentication > Emails** (Templates). Cole o HTML de cada arquivo no modelo correspondente:

| Modelo no Supabase | Assunto (Subject) | Arquivo |
|---|---|---|
| Confirm signup | `Confirme seu e-mail · Confirme su correo — TORQ AI` | `confirmar-cadastro.html` |
| Reset password | `Redefinir senha · Restablecer contraseña — TORQ AI` | `redefinir-senha.html` |

Por que estes modelos: o link usa `token_hash`, que funciona mesmo quando a pessoa se cadastra no computador e abre
o e-mail no celular (o modelo padrão do Supabase falha nesse caso). O texto vem em português e espanhol.

Requisito: em **Authentication > URL Configuration > Redirect URLs**, cadastre `https://app.SEUDOMINIO/**`
(com os dois asteriscos), para que o endereço de retorno com `?next=...` seja aceito. Sem isso, o Supabase usa só o
Site URL e o link do e-mail não funciona.

Teste: cadastre uma conta nova, abra o e-mail em outro aparelho e toque no botão; deve abrir o sistema já conectado.

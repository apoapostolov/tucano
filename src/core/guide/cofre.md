# Cofre
> Chaves, tokens e logins de sites que os agentes usam sem ver o valor: quem pode usar, aprovação por uso, pedido no chat, sessões do navegador, registro e importação.

O Cofre fica no pé da barra lateral, embaixo de **Conectores**. Cada chave tem um nome de variável (`STRIPE_KEY`) e um valor cifrado no chaveiro, que nunca mais aparece: só o final (`••••a1b2`). No lugar dele, vale uma referência do 1Password (`op://Cofre/Item/campo`), lida a cada uso.

## Como o agente usa
Um agente com computador pede uma chave pelo nome no comando. O Tucano confere a liberação, põe o valor como variável de ambiente **só naquele comando** e troca por `[cofre:STRIPE_KEY]` no que ele imprime, antes de o agente ler; nos passos, aparece a chave usada. Um serviço (`start_service`) também leva chaves no ambiente enquanto roda.

Sem computador, usa só pelos conectores.

## Logins de sites
Na aba **Logins**: site, usuário e senha (ou `op://`). Liberado a um agente com navegador, o app digita no endereço exato do site, e ele nunca vê a senha. Um login por site pra cada agente, também salvo na página dele.

## Sessões
A aba **Sessões** lista onde o navegador de cada agente entrou: num time, o seu e, pra admin, o do time. **Sair** fecha um site; **Sair de todas**, tudo, até o de antes desta versão, que a lista não mostra.

## Quando falta uma chave
O agente pede no chat, num card com o nome da chave (ou o site) e o motivo. Qualquer pessoa da conversa cola ali, direto no Cofre, sem passar pelo chat nem pelo agente, que continua sozinho. Colada, fica entre as suas (só um admin marca **Salvar no time**); se já existe, o card oferece **Liberar** a do time, só um admin.

## Quem pode usar
Uma chave nova não vale pra nenhum agente. Na chave (Editar) ou na página do agente (**Ferramentas › Chaves do Cofre**), marque quem pode usar. Sem a marca, ele não roda o comando e fica sabendo quais tem.

## Pedir aprovação a cada uso
Ligado numa chave, todo comando que a usa espera alguém aprovar, com o comando inteiro à vista. Bom pra chaves de dinheiro ou produção. Uma chave assim não entra num serviço.

## Do time e minhas
Num Tucano com pessoas, há duas gavetas:
- **Do time:** só um admin cria, muda e libera; os agentes usam em qualquer trabalho.
- **Minhas:** qualquer pessoa cria as suas, que ninguém mais vê e só um agente usa no trabalho que ela pediu. Uma chave sua com o mesmo nome de uma do time vale no lugar dela nos seus pedidos. Nos conectores é parecido: veja **conectores**.

## Importar
**Importar .env** mostra cada linha antes de guardar: nova, já existe (só troca o valor se marcar) ou não entra. **Importar CSV** lê o `Chrome Passwords.csv` e o `logins.csv` do Firefox no seletor do sistema; cada linha aparece antes de guardar: nova, já salva (a senha só troca se marcar) ou fora, com o motivo. Nada é liberado pra agente; o CSV fica onde está, sem cifra.

## Nos conectores
Uma variável de conector pode apontar pra uma chave do time: `cofre:STRIPE_KEY`. Trocou no Cofre, troca no conector na próxima conexão.

## Registro
A aba **Registro** mostra cada uso: chave ou login, agente, pra quem era o trabalho e o link da conversa. Nunca o valor. O admin vê os usos do time; cada pessoa, os seus.

## Nomes que não podem
Nomes do próprio terminal (`PATH`, `HOME`, `LD_…`, `TUCANO_…` e parecidos) não podem ser chaves.

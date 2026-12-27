# A última leitura de cada Event fica num arquivo do aparelho, fora do cofre da Session

Para consultar a programação sem conexão (PROJ-231), o app guarda a última leitura bem-sucedida de cada Event, da sua programação, da lista de Events do Group e, desde a PROJ-308, da lista de Groups da pessoa num arquivo da pasta do app (`expo-file-system`), restaura-o ao abrir e o mostra com o aviso de quando foi lida quando uma releitura falha. A Session continua no SecureStore (ADR-0001): o cofre do aparelho é pequeno e feito para segredos, e uma programação não é um segredo nem cabe nele.

## Considered Options

- **SecureStore**: já usado pela Session, mas com limite de tamanho e pensado para credenciais; uma programação de vários dias passa do limite.
- **`@tanstack/react-query-persist-client` + AsyncStorage**: pronto, mas duas dependências novas e um provider que persiste o cache inteiro, inclusive o que não deve sobreviver (Participants, perfil).
- **Arquivo próprio com `dehydrate`/`hydrate` do TanStack Query**: uma dependência do Expo, só o que escolhemos guardar (`query-persistence.ts`).

## Consequences

- Só ficam as leituras de `['events', id, ...]`, `['groups', id, 'events']` e `['groups']`, e só as que deram certo; o `gcTime` de 7 dias vale só para essas raízes, o resto do cache segue como antes.
- "Sair" ou a expiração da Session esvaziam o cache e o arquivo na mesma hora, para que a leitura de uma pessoa nunca apareça para outra no mesmo aparelho.
- O app só abre as telas depois de restaurar o arquivo; um arquivo ilegível é ignorado, nunca trava o app.
- O arquivo sobrevive à atualização do app, então pode ter sido escrito no formato de uma versão anterior. Ao restaurar, cada programação passa pelo schema atual (`upgradeSavedRead`): uma sem as marcas da PROJ-202 abre sem nada riscado, e uma que o app não sabe mais ler é descartada, sozinha. O Audience "Todos" salvo volta como "não informado": antes de a API enviá-lo, o app gravava "Todos" em todo item, e os dois não se distinguem. Até a próxima leitura o editor diz em "Quem vê" que ainda não sabe e não envia o Audience.
- A web (só preview de desenvolvimento) usa o `localStorage`.
- A lista de Groups (`['groups']`: id e nome) entra porque o Início só mostra os Events salvos de um Group que ele conhece: sem ela, "Abrir sem conexão" (PROJ-308) abria numa mensagem de erro. O botão só aparece com a lista de Groups e a de Events do Group que o Início vai mostrar salvas. Quem saiu de um Group ainda o vê sem conexão, até a próxima leitura.

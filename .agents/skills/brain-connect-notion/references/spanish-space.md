# A Notion space in Spanish

For SKILL.md, from step 2 on (spec/setup.md §18.3). The space decides, never `settings.language`: an English space gets none of steps 1 to 6, whatever language the user is spoken to in, and a brain that still holds `es` is set back first ("An English space", below).

**It is Spanish** when its page is called **Datos del cerebro**, or when most of the database titles on its Brain Data page are Spanish.

1. **The language first.** Before the first id of step 4, run `brain config set notion.language '"es"'`. `INPUT_INVALID`: the brain is still connected to an English space. Store nothing, and ask whether this space replaces it. On a yes, empty each id of `notion.databases` (`brain config set notion.databases.<key> '""'`) and `notion.tasks.database`, then start again here.
2. **The names.** `<product.path>/notion/manifest.json` gives each database, property and option its `labels`, `en` and `es`. Wherever SKILL.md, the design or a module's steps name something in English, look for the `es` label of the same entry (Areas is Áreas; Key Results is Resultados clave). The `brain.json` keys of step 2 stay as they are. Report a difference with the Spanish name.
3. **Step 4a** is unchanged: the line `Template version: NNNN` is in English in both languages.
4. **The default Tasks database** (step 5): its mapping holds the space's own names. Set each that the database has, by its Spanish name, with `brain config set notion.tasks.<key> '"<name>"'`, and `""` where step 5 says so for a missing one:

   | Key | Spanish space | English space |
   |---|---|---|
   | `properties.title` | Nombre | Name |
   | `properties.status` | Estado | Status |
   | `properties.due` | Fecha límite | Due |
   | `properties.project` | Proyecto | Project |
   | `properties.area` | Área | Area |
   | `properties.owner` | Personas | People |
   | `properties.meeting` | Reunión | Meeting |
   | `properties.source` | Fuente | Source |
   | `properties.brain_id` | ID del cerebro | Brain ID |
   | `properties.kind` | Tipo | Kind |
   | `properties.document_asked` | Documento pedido | Document asked |
   | `properties.agent` | Agente | Agent |
   | `properties.factory` | Fábrica | Factory |
   | `new_task_status` | Por hacer | To Do |
   | `waiting_on_status` | En espera | Waiting On |
   | `wont_do_status` | Descartada | Won't Do |

   Tipo has the options Tarea, Pregunta and Riesgo, and Agente the option Cerebro. The button is Guardar. `status_type` and `owner_type` are values of the brain: `"status"` and `"relation"`, as in English.
5. **The user's own tasks database** is mapped as SKILL.md says, by the names it has.
6. **The other names of a Spanish space:** How it works is Cómo funciona, First things first is Primeros pasos, the Skills database is Habilidades, and an example row starts with `Ejemplo · `.

## An English space, in a brain that holds `es`

The space decides in this direction too. When the titles are in English and `brain config get notion` shows `"language": "es"`, do this before the first id of step 4:

1. **The old ids.** With an id left in `notion.databases` or `notion.tasks.database`, ask whether this space replaces the Spanish one. On a no, store nothing and stop. On a yes, empty each id, as in step 1 above.
2. **The language.** `brain config unset notion.language`.
3. **The default Tasks database:** set each key of the table above that the database has to its name in the last column. The user's own database is mapped by the names it has.

Then go on with SKILL.md, with the names in English.

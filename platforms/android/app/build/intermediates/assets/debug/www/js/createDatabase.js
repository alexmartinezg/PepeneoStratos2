/* Archivo: www/js/services/createDatabase.js */

var db = null;

/**
 * 1. CONFIGURACIÓN DE LA CONEXIÓN
 * Detecta si debe usar SQLite Nativo (Celular) o WebSQL (Navegador)
 */
function connexionDatabase() {
    var shortName = 'db_farma.db';
    var version = '1.0';
    var displayName = 'Display Information';
    var maxSize = 1024 * 1024 * 20; // 20MB

    if (db !== null) return db;

    // Prioridad: Plugin Nativo de SQLite para Android moderno
    if (window.cordova && window.sqlitePlugin) {
        db = window.sqlitePlugin.openDatabase({
            name: shortName,
            location: 'default'
        });
        console.log("Conexión: SQLite Nativo (Celular)");
    }
    // Respaldo: WebSQL para pruebas en Chrome/Navegadores antiguos
    else if (window.openDatabase) {
        db = window.openDatabase('db_farma', version, displayName, maxSize);
        console.log("Conexión: WebSQL (Navegador)");
    } else {
        console.error("Error: El entorno no soporta bases de datos locales.");
    }
    return db;
}

/**
 * 2. UTILIDADES DE SQL
 * Genera el comando DROP TABLE para limpiar antes de crear
 */
function sqlDropTable(table) {
    if (!table) return null;

    var query = table.toUpperCase();
    var starpos = query.indexOf('CREATE TABLE ') + 13;
    var endpos = query.indexOf('(');

    if (starpos < 13 || endpos === -1) return null;

    var tablename = table.substring(starpos, endpos).trim();
    // Evitamos borrar la tabla 'setting' si es vital para la app
    if (tablename !== "" && tablename.toLowerCase() !== "setting") {
        return "DROP TABLE IF EXISTS " + tablename + ";";
    }
    return null;
}

/**
 * 3. EJECUCIÓN DE CONSULTAS (Querys)
 */
function ExcQuery(query, callback, error) {
    console.log('Ejecutando ExcQuery...');
    var database = connexionDatabase();

    database.transaction(function (tx) {
        tx.executeSql(query, [], function (tx, result) {
            if (callback) callback(result);
        }, function (tx, err) {
            console.error('Error en ExcQuery:', err.message);
            if (error) error(err);
        });
    });
}

/**
 * 4. CREACIÓN MASIVA DE TABLAS (Desde sql.txt)
 */
function CreateDatabase() {
    console.log('Iniciando proceso CreateDatabase...');

    // Esperamos a que Cordova esté listo para cargar el plugin nativo
    document.addEventListener('deviceready', function() {
        $.get('sql.txt', function (resp) {
            console.log("Archivo sql.txt cargado con éxito.");
            var datos = resp.split(";");

            for (var i = 0; i < datos.length; i++) {
                var queryOriginal = datos[i].trim();

                if (queryOriginal.length > 10) { // Validamos que no sea un string vacío
                    var dropQuery = sqlDropTable(queryOriginal);

                    if (dropQuery) {
                        qryTables(dropQuery);
                    }
                    qryTables(queryOriginal);
                }
            }
        }).fail(function (error) {
            console.error("Error crítico al leer sql.txt. Verifica que el archivo exista en www/.");
        });
    }, false);
}

/**
 * 5. PROCESAMIENTO INDIVIDUAL DE TABLAS
 */
function qryTables(sql) {
    var database = connexionDatabase();
    database.transaction(function (tx) {
        tx.executeSql(sql, [], function (tx, result) {
            localStorage.setItem('db', 1);
            console.log("SQL OK: " + sql.substring(0, 40) + "...");
        }, function (tx, err) {
            // tx.message contiene el error detallado de SQLite
            console.error("Fallo en query: " + sql, err.message);
        });
    });
}

/**
 * 6. OPCIONES DE MONEDA
 */
function monedaOpciones() {
    return [
        { name: 'HNL', value: 'L' },
        { name: 'CRC', value: '₡' },
        { name: 'DOP', value: 'RD$' },
        { name: 'SVC', value: '$' },
        { name: 'GTQ', value: 'Q' },
        { name: 'MXN', value: '$' },
        { name: 'NIO', value: 'C$' },
        { name: 'PAB', value: 'B/.' }
    ];
}
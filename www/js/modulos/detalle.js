angular
  .module("detalle.controllers", ["ngCordova", "detalle.services"])
  .controller(
    "detalleCtrl",
    function (
      $cordovaFile,
      $anchorScroll,
      $location,
      $rootScope,
      $ionicPopup,
      $state,
      $scope,
      $stateParams,
      $ionicLoading,
      $timeout,
      $http,
      ionicMaterialInk,
      ionicMaterialMotion,
      pepeneoService
    ) {
      $scope.pepeneo = [];
      var text = "";
      $scope.hasMore = false;
      $scope.limite = 30;
      $scope.orden = "";
      $scope.filtro = "";
      $scope.moneda = localStorage.getItem("moneda");

      // Envío REAL habilitado: las solicitudes se procesan en la API.
      // Evita solicitudes duplicadas si se pulsa Enviar varias veces.
      var envioPedidoEnCurso = false;

      function formatoHoraPrueba(fecha) {
        function dos(n) { return String(n).padStart(2, "0"); }
        function tres(n) { return String(n).padStart(3, "0"); }
        return fecha.getFullYear() + "-" + dos(fecha.getMonth() + 1) + "-" +
          dos(fecha.getDate()) + " " + dos(fecha.getHours()) + ":" +
          dos(fecha.getMinutes()) + ":" + dos(fecha.getSeconds()) + "." +
          tres(fecha.getMilliseconds());
      }

      function formatoDuracionPrueba(milisegundos) {
        var ms = Math.max(0, milisegundos);
        var horas = Math.floor(ms / 3600000);
        var minutos = Math.floor((ms % 3600000) / 60000);
        var segundos = Math.floor((ms % 60000) / 1000);
        var resto = ms % 1000;
        function dos(n) { return String(n).padStart(2, "0"); }
        return dos(horas) + ":" + dos(minutos) + ":" +
          dos(segundos) + "." + String(resto).padStart(3, "0");
      }

      // Hora local de referencia del dispositivo, una vez por factura.
      // La hora oficial la registra la API al recibir registrarInicioPepeneo.
      function inicioLocalPepeneo(factura) {
        var llave = "pepeneo_fecha_inicio_" + factura;
        var guardado = localStorage.getItem(llave);
        var fecha = guardado ? new Date(guardado) : null;
        if (!fecha || isNaN(fecha.getTime())) {
          fecha = new Date();
          localStorage.setItem(llave, fecha.toISOString());
        }
        return fecha;
      }

      // =============================================================
      // HISTORIAL DE ENVIOS (30 DIAS)
      // Android/iOS Cordova: archivos .txt persistentes por dia.
      // Navegador sin plugin: respaldo en localStorage + exportar .txt.
      // Requiere cordova-plugin-file para crear archivos nativos.
      // =============================================================
      var CARPETA_LOGS_PEPENEO = "PepeneoLogs";
      var RETENCION_LOGS_DIAS = 30;
      var colaEscrituraLogPepeneo = Promise.resolve();
      var avisoFallbackLogMostrado = false;

      function fechaCortaLog(fecha) {
        function p(n) { return String(n).padStart(2, "0"); }
        return fecha.getFullYear() + "-" + p(fecha.getMonth() + 1) + "-" + p(fecha.getDate());
      }

      function archivoLogPepeneo(fecha) {
        return "pepeneo_" + fechaCortaLog(fecha) + ".txt";
      }

      function rutaCordovaLogs() {
        if (typeof cordova === "undefined" || !cordova.file ||
            typeof window.resolveLocalFileSystemURL !== "function") {
          return null;
        }
        // Directorio específico de la app, no el caché.
        return cordova.file.externalDataDirectory || cordova.file.dataDirectory || null;
      }

      function directorioLogsPepeneo() {
        return new Promise(function (resolve, reject) {
          var raiz = rutaCordovaLogs();
          if (!raiz) { reject(new Error("Cordova File no disponible")); return; }
          window.resolveLocalFileSystemURL(raiz, function (raizEntry) {
            raizEntry.getDirectory(CARPETA_LOGS_PEPENEO, { create: true },
              resolve, reject);
          }, reject);
        });
      }

      function listarEntradasNativasPepeneo(dir) {
        return new Promise(function (resolve, reject) {
          var reader = dir.createReader();
          var entradas = [];
          function siguienteGrupo() {
            reader.readEntries(function (grupo) {
              if (!grupo.length) { resolve(entradas); return; }
              entradas = entradas.concat(grupo);
              siguienteGrupo();
            }, reject);
          }
          siguienteGrupo();
        });
      }

      function leerArchivoNativoPepeneo(entry) {
        return new Promise(function (resolve, reject) {
          entry.file(function (archivo) {
            var lector = new FileReader();
            lector.onload = function () { resolve(String(lector.result || "")); };
            lector.onerror = reject;
            lector.readAsText(archivo, "UTF-8");
          }, reject);
        });
      }

      function fechaLimiteLogsPepeneo() {
        var fecha = new Date();
        fecha.setHours(0, 0, 0, 0);
        fecha.setDate(fecha.getDate() - (RETENCION_LOGS_DIAS - 1));
        return fechaCortaLog(fecha);
      }

      function limpiarRespaldoWebPepeneo() {
        var limite = fechaLimiteLogsPepeneo();
        for (var i = localStorage.length - 1; i >= 0; i--) {
          var llave = localStorage.key(i);
          var coincide = /^pepeneo_log_dia_(\d{4}-\d{2}-\d{2})$/.exec(llave || "");
          if (coincide && coincide[1] < limite) localStorage.removeItem(llave);
        }
      }

      function limpiarLogsNativosPepeneo(dir) {
        return listarEntradasNativasPepeneo(dir).then(function (entradas) {
          var limite = fechaLimiteLogsPepeneo();
          var tareas = entradas.filter(function (e) {
            var m = /^pepeneo_(\d{4}-\d{2}-\d{2})\.txt$/.exec(e.name) ||
              /^pepeneo_export_(\d{4}-\d{2}-\d{2})_\d+\.txt$/.exec(e.name);
            return e.isFile && m && m[1] < limite;
          }).map(function (e) {
            return new Promise(function (resolve) {
              e.remove(function () { resolve(); }, function (err) {
                console.warn("[PEPENEO LOG] No se pudo eliminar archivo antiguo:", e.name, err);
                resolve();
              });
            });
          });
          return Promise.all(tareas);
        });
      }

      function limpiarLogsPepeneo() {
        limpiarRespaldoWebPepeneo();
        if (!rutaCordovaLogs()) return Promise.resolve();
        return directorioLogsPepeneo().then(limpiarLogsNativosPepeneo);
      }

      function guardarArchivoNativoPepeneo(dir, nombre, texto) {
        return new Promise(function (resolve, reject) {
          dir.getFile(nombre, { create: true }, function (entrada) {
            entrada.createWriter(function (writer) {
              writer.onwriteend = function () { resolve(entrada.toURL()); };
              writer.onerror = reject;
              // Añadir sin sobrescribir las entradas anteriores del día.
              writer.seek(writer.length);
              writer.write(new Blob([texto], { type: "text/plain;charset=utf-8" }));
            }, reject);
          }, reject);
        });
      }

      function guardarBloquePepeneo(info) {
        var fechaFin = info.fin || new Date();
        var linea = "\n========== PEPENEO " + (info.estado || "SIN ESTADO") + " ==========\n" +
          "Factura: " + String(info.factura || "").replace(/[\r\n]/g, " ") + "\n" +
          "Intento: " + info.intento + "\n" +
          "Inicio local: " + formatoHoraPrueba(info.inicio) + "\n" +
          "Fecha/hora envío: " + formatoHoraPrueba(fechaFin) + "\n" +
          "Tiempo transcurrido: " + formatoDuracionPrueba(fechaFin - info.inicio) + "\n" +
          "Tiempo (segundos): " + ((fechaFin - info.inicio) / 1000).toFixed(3) + "\n" +
          "Hora solicitud API: " + (info.horaSolicitud ? formatoHoraPrueba(info.horaSolicitud) : "No disponible") + "\n" +
          "Duración solicitud API: " + (info.horaSolicitud ? formatoDuracionPrueba(fechaFin - info.horaSolicitud) : "No disponible") + "\n" +
          "Paquetes confirmados: " + (info.confirmados === undefined ? "No disponible" : info.confirmados) + "\n" +
          "Productos agrupados: " + info.productos + "\n" +
          "Unidades escaneadas: " + info.unidades + "\n" +
          "Paquetes: " + info.paquetes + "\n" +
          "Estado: " + info.estado + "\n" +
          "Nota: Los horarios son del dispositivo, no del servidor.\n";
        // Cola de escritura: aun si los intentos ocurren a 0 ms, no se pisan.
        colaEscrituraLogPepeneo = colaEscrituraLogPepeneo.catch(function () {})
          .then(function () {
            return limpiarLogsPepeneo().then(function () {
              var nombre = archivoLogPepeneo(fechaFin);
              if (!rutaCordovaLogs()) {
                if (!avisoFallbackLogMostrado) {
                  console.warn("[PEPENEO LOG] Sin cordova-plugin-file: respaldo temporal en localStorage. Para archivos nativos instala el plugin.");
                  avisoFallbackLogMostrado = true;
                }
                var llave = "pepeneo_log_dia_" + fechaCortaLog(fechaFin);
                localStorage.setItem(llave, (localStorage.getItem(llave) || "") + linea);
                return "localStorage/" + nombre;
              }
              return directorioLogsPepeneo().then(function (dir) {
                return guardarArchivoNativoPepeneo(dir, nombre, linea);
              });
            });
          });
        colaEscrituraLogPepeneo.then(function (ubicacion) {
          console.info("[PEPENEO LOG] Guardado:", ubicacion);
        }).catch(function (error) {
          console.error("[PEPENEO LOG] NO se pudo guardar este intento:", error);
        });
        return colaEscrituraLogPepeneo;
      }

      function leerLogsPepeneo() {
        // Espera todos los intentos pendientes de escritura.
        return colaEscrituraLogPepeneo.catch(function () {}).then(function () {
          return limpiarLogsPepeneo().then(function () {
            if (!rutaCordovaLogs()) {
              var fechas = [];
              for (var i = 0; i < localStorage.length; i++) {
                var key = localStorage.key(i);
                var m = /^pepeneo_log_dia_(\d{4}-\d{2}-\d{2})$/.exec(key || "");
                if (m) fechas.push(m[1]);
              }
              return fechas.sort().map(function (fecha) {
                return { nombre: "pepeneo_" + fecha + ".txt",
                  contenido: localStorage.getItem("pepeneo_log_dia_" + fecha) || "",
                  ruta: "localStorage" };
              });
            }
            return directorioLogsPepeneo().then(function (dir) {
              return listarEntradasNativasPepeneo(dir).then(function (entradas) {
                entradas = entradas.filter(function (e) {
                  return e.isFile && /^pepeneo_\d{4}-\d{2}-\d{2}\.txt$/.test(e.name);
                }).sort(function (a, b) { return a.name.localeCompare(b.name); });
                return Promise.all(entradas.map(function (e) {
                  return leerArchivoNativoPepeneo(e).then(function (contenido) {
                    return { nombre: e.name, contenido: contenido, ruta: e.toURL() };
                  });
                }));
              });
            });
          });
        });
      }

      function mostrarLogsPepeneo() {
        return leerLogsPepeneo().then(function (archivos) {
          console.table(archivos.map(function (f) {
            return { archivo: f.nombre, caracteres: f.contenido.length, ruta: f.ruta };
          }));
          archivos.forEach(function (f) {
            console.log("\n--- " + f.nombre + " ---\n" + f.contenido);
          });
          return archivos;
        }).catch(function (e) { console.error("[PEPENEO LOG] Error leyendo logs:", e); });
      }

      function exportarLogsPepeneo() {
        return leerLogsPepeneo().then(function (archivos) {
          if (!archivos.length) { console.warn("[PEPENEO LOG] No existen registros todavía."); return; }
          var contenido = archivos.map(function (f) {
            return "######## " + f.nombre + " ########\n" + f.contenido;
          }).join("\n");
          var nombre = "pepeneo_export_" + fechaCortaLog(new Date()) + "_" + Date.now() + ".txt";
          function descargarEnNavegador() {
            var blob = new Blob([contenido], { type: "text/plain;charset=utf-8" });
            var url = URL.createObjectURL(blob);
            var a = document.createElement("a");
            a.href = url;
            a.download = nombre;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
          }
          if (!rutaCordovaLogs()) { descargarEnNavegador(); return; }
          return directorioLogsPepeneo().then(function (dir) {
            // Archivo exportable dentro del directorio persistente de la app.
            return guardarArchivoNativoPepeneo(dir, nombre, contenido).then(function (ruta) {
              console.info("[PEPENEO LOG] Exportación creada:", ruta);
              var compartir = window.plugins && window.plugins.socialsharing;
              if (compartir && typeof compartir.shareWithOptions === "function") {
                compartir.shareWithOptions({ files: [ruta], subject: "Logs Pepeneo (30 días)" },
                  function () { console.info("[PEPENEO LOG] Compartir completado."); },
                  function (err) { console.warn("[PEPENEO LOG] No se compartió:", err); });
              } else {
                console.warn("[PEPENEO LOG] Para compartir el archivo desde Android agrega cordova-plugin-x-socialsharing. Puedes recuperarlo por USB/ADB desde la ruta indicada o usar verLogsPepeneo() y copiar el texto de consola.");
                console.log("[PEPENEO LOG] CONTENIDO PARA COPIAR:\n" + contenido);
              }
              return ruta;
            });
          });
        }).catch(function (e) { console.error("[PEPENEO LOG] Error exportando:", e); });
      }

      window.verLogsPepeneo = mostrarLogsPepeneo;
      window.exportarLogsPepeneo = exportarLogsPepeneo;
      window.limpiarLogsAntiguosPepeneo = limpiarLogsPepeneo;

      $(document).unbind("keypress");
      $(document).on("keypress", function (event) {
        if (event.keyCode === 13) {
          event.preventDefault();
          $scope.scan();
          console.log("scan");
        } else {
          text += String.fromCharCode(event.keyCode);
        }
      });

      function cantidadValida(valor) {
        var numero = Number(valor);
        return Number.isSafeInteger(numero) && numero > 0 ? numero : null;
      }

      function sonidoPepeneo(nombre) {
        try {
          var audio = new Media(getAbsPath() + "www/sounds/" + nombre + ".mp3",
            function () {}, function (error) { console.warn("Audio Pepeneo:", error); });
          audio.play();
          setTimeout(function () { audio.stop(); audio.release(); }, 1000);
        } catch (e) {
          console.warn("No se pudo reproducir el sonido:", e);
        }
      }

      function guardarUltimaTarjeta(fila) {
        if (!fila) return;
        var factura = localStorage.getItem("cod_venta");
        localStorage.setItem("last", String(fila.prd_code));
        localStorage.setItem("last_rowid_" + factura, String(fila.detalle_rowid));
      }

      function refrescarTarjeta(rowid, agregarSiNoVisible) {
        var factura = localStorage.getItem("cod_venta");
        connexionDatabase();
        db.readTransaction(function (tx) {
          tx.executeSql(
            "SELECT rowid AS detalle_rowid, * FROM detalle WHERE rowid = ? AND cod_venta = ? LIMIT 1",
            [rowid, factura],
            function (tx, result) {
              if (!result.rows.length) return;
              var fila = result.rows.item(0);
              $scope.$evalAsync(function () {
                var index = $scope.pepeneo.findIndex(function (p) {
                  return String(p.detalle_rowid) === String(fila.detalle_rowid);
                });
                if (index >= 0) {
                  $scope.pepeneo[index] = fila;
                } else if (agregarSiNoVisible) {
                  $scope.pepeneo.push(fila);
                }
              });
            },
            function (tx, error) { console.error("Error refrescando tarjeta:", error); }
          );
        });
      }

      function refrescarTarjetasProducto(prdCode) {
        var factura = localStorage.getItem("cod_venta");
        connexionDatabase();
        db.readTransaction(function (tx) {
          tx.executeSql(
            "SELECT rowid AS detalle_rowid, * FROM detalle " +
            "WHERE prd_code = ? AND cod_venta = ? ORDER BY rowid ASC",
            [prdCode, factura],
            function (tx, result) {
              var filas = [];
              for (var i = 0; i < result.rows.length; i++) filas.push(result.rows.item(i));
              $scope.$evalAsync(function () {
                filas.forEach(function (fila) {
                  var index = $scope.pepeneo.findIndex(function (p) {
                    return String(p.detalle_rowid) === String(fila.detalle_rowid);
                  });
                  if (index >= 0) $scope.pepeneo[index] = fila;
                  else if (Number(fila.scan) > 0) $scope.pepeneo.push(fila);
                });
              });
            },
            function (tx, error) { console.error("Error refrescando producto:", error); }
          );
        });
      }

      $scope.sendOrden = function (pepeneo) {
        if (envioPedidoEnCurso) {
          console.warn("[PEPENEO] Ya existe un envío en curso; no se duplicará la solicitud.");
          return;
        }
        $ionicPopup.show({
          template: '<b style="align:center">¿Está seguro de enviar el pedido al servidor?</b>',
          title: "<b>Enviar Pedido</b>",
          buttons: [
            { text: "Cancelar", type: "cancel" },
            {
              text: "Enviar",
              type: "accent",
              onTap: function () {
                if (envioPedidoEnCurso) return;
                var factura = localStorage.getItem("cod_venta");
                if (!factura) {
                  $scope.showmessage("No hay factura seleccionada");
                  return;
                }

                envioPedidoEnCurso = true;
                connexionDatabase();
                db.readTransaction(function (tx) {
                  tx.executeSql(
                    "SELECT prd_code, SUM(COALESCE(CAST(scan AS INTEGER), 0)) AS scan " +
                    "FROM detalle WHERE cod_venta = ? AND CAST(scan AS INTEGER) > 0 " +
                    "GROUP BY prd_code ORDER BY prd_code",
                    [factura],
                    function (tx, resultado) {
                      if (!resultado.rows.length) {
                        envioPedidoEnCurso = false;
                        $scope.showmessage("No hay productos escaneados aún");
                        return;
                      }

                      var partes = [];
                      var unidades = 0;
                      for (var i = 0; i < resultado.rows.length; i++) {
                        var fila = resultado.rows.item(i);
                        partes.push(fila.prd_code + "#" + fila.scan);
                        unidades += Number(fila.scan) || 0;
                      }

                      var listas = [];
                      var paquete = "";
                      partes.forEach(function (parte) {
                        var candidato = paquete ? paquete + ";" + parte : parte;
                        if (candidato.length > 7900 && paquete) {
                          listas.push(paquete);
                          paquete = parte;
                        } else {
                          paquete = candidato;
                        }
                      });
                      if (paquete) listas.push(paquete);

                      var inicio = inicioLocalPepeneo(factura);
                      var horaSolicitud = new Date();
                      var confirmados = 0;
                      var intentoKey = "pepeneo_intentos_reales_" + factura;
                      var intento = (Number(localStorage.getItem(intentoKey)) || 0) + 1;
                      localStorage.setItem(intentoKey, String(intento));

                      function registrarEnvio(estado) {
                        var fin = new Date();
                        console.table([{
                          "Factura": factura,
                          "Intento": intento,
                          "Inicio local": formatoHoraPrueba(inicio),
                          "Solicitud API": formatoHoraPrueba(horaSolicitud),
                          "Finalización": formatoHoraPrueba(fin),
                          "Duración total": formatoDuracionPrueba(fin - inicio),
                          "Duración API": formatoDuracionPrueba(fin - horaSolicitud),
                          "Paquetes confirmados": confirmados + "/" + listas.length,
                          "Estado": estado
                        }]);
                        guardarBloquePepeneo({
                          factura: factura,
                          intento: intento,
                          inicio: inicio,
                          fin: fin,
                          horaSolicitud: horaSolicitud,
                          confirmados: confirmados,
                          productos: partes.length,
                          unidades: unidades,
                          paquetes: listas.length,
                          estado: estado
                        });
                      }

                      var path = getServerPath() +
                        "&action=actualizarPepeneo&formaEnvio=POST&format=json";
                      $ionicLoading.show({ template: "Enviando" });

                      function enviarPaquete(indice) {
                        if (indice >= listas.length) {
                          registrarEnvio("ENVIADO - CONFIRMADO POR API");
                          connexionDatabase();
                          db.transaction(function (tx) {
                            tx.executeSql("DELETE FROM detalle WHERE cod_venta = ?", [factura]);
                            tx.executeSql("DELETE FROM ordenes WHERE cod_venta = ?", [factura]);
                          }, function (error) {
                            $ionicLoading.hide();
                            console.error("[PEPENEO] Enviado, pero falló limpieza local:", error);
                            $scope.showmessage("Servidor confirmó el pedido, pero no se pudo limpiar la orden local. No vuelva a enviarlo sin verificar.");
                          }, function () {
                            var enviadas;
                            try { enviadas = JSON.parse(localStorage.getItem("ordenes_enviadas") || "[]"); }
                            catch (e) { enviadas = []; }
                            if (!Array.isArray(enviadas)) enviadas = [];
                            if (enviadas.indexOf(String(factura)) === -1) {
                              enviadas.push(String(factura));
                              localStorage.setItem("ordenes_enviadas", JSON.stringify(enviadas));
                            }
                            localStorage.removeItem("last_rowid_" + factura);
                            localStorage.removeItem("pepeneo_fecha_inicio_" + factura);
                            localStorage.removeItem("pepeneo_iniciado_" + factura);
                            localStorage.removeItem(intentoKey);
                            localStorage.removeItem("cod_venta");
                            envioPedidoEnCurso = false;
                            $ionicLoading.hide();
                            alert("Pedido Enviado Exitosamente.");
                            $state.go("app.ordenes");
                          });
                          return;
                        }

                        $http.post(path, {
                          usuario: localStorage.getItem("user"),
                          lista: listas[indice],
                          factura: factura
                        }).then(function (response) {
                          if (response.data === "OK") {
                            confirmados++;
                            enviarPaquete(indice + 1);
                          } else {
                            registrarEnvio("ERROR - RESPUESTA API");
                            envioPedidoEnCurso = false;
                            $ionicLoading.hide();
                            console.error("Respuesta inesperada de actualizarPepeneo:", response.data);
                            $scope.showmessage("El servidor no confirmó todos los paquetes. Revise el estado del pedido antes de reintentarlo.");
                          }
                        }).catch(function (error) {
                          registrarEnvio("ERROR - CONEXION O SERVIDOR");
                          envioPedidoEnCurso = false;
                          $ionicLoading.hide();
                          console.error("Error enviando Pepeneo:", error);
                          $scope.showmessage("No fue posible confirmar el envío. Verifique el pedido en el servidor antes de reintentarlo.");
                        });
                      }
                      enviarPaquete(0);
                    },
                    function (tx, error) {
                      envioPedidoEnCurso = false;
                      console.error("[PEPENEO] Error leyendo productos:", error);
                      $scope.showmessage("Error leyendo productos: " + error.message);
                    }
                  );
                }, function (error) {
                  envioPedidoEnCurso = false;
                  console.error("[PEPENEO] Error consultando SQLite:", error);
                  $scope.showmessage("Error consultando los productos del pedido.");
                });
              }
            }
          ]
        });
      };

      $scope.resolver = function (p) {
        var filaId = p.detalle_rowid;
        $ionicPopup.show({
          template: '<b style="align:center">' + p.prd_name + '</b><br>' +
            'Ingrese la cantidad a remover ' +
            '<label class="item item-input"><input id="ordQrty" type="number" min="1" step="1"></label>',
          title: "<b>Resolver</b>",
          buttons: [
            { text: "Cancelar", type: "cancel" },
            {
              text: "Resolver", type: "accent",
              onTap: function (e) {
                var cantidad = cantidadValida($("#ordQrty").val());
                if (!cantidad) {
                  $scope.showmessage("Ingrese una cantidad entera mayor que cero");
                  e.preventDefault(); return;
                }
                if (filaId === undefined || filaId === null) {
                  $scope.showmessage("No se identificó la tarjeta. Recargue la lista");
                  return;
                }
                var factura = localStorage.getItem("cod_venta");
                var errorNegocio = null;
                connexionDatabase();
                db.transaction(function (tx) {
                  tx.executeSql(
                    "SELECT scan FROM detalle WHERE rowid = ? AND cod_venta = ? LIMIT 1",
                    [filaId, factura],
                    function (tx, result) {
                      if (!result.rows.length) { errorNegocio = "Tarjeta no encontrada"; return; }
                      var actual = Number(result.rows.item(0).scan) || 0;
                      if (cantidad > actual) {
                        errorNegocio = "La cantidad ingresada es mayor a la cantidad escaneada";
                        return;
                      }
                      tx.executeSql(
                        "UPDATE detalle SET scan = ? WHERE rowid = ? AND cod_venta = ?",
                        [actual - cantidad, filaId, factura]
                      );
                    }
                  );
                }, function (error) {
                  console.error("Error al resolver:", error);
                  $scope.showmessage("No se pudo resolver la cantidad");
                }, function () {
                  if (errorNegocio) { $scope.showmessage(errorNegocio); return; }
                  text = "";
                  refrescarTarjeta(filaId, false);
                });
              }
            }
          ]
        });
      };

      $scope.manualInput = function (key, p) {
        $ionicPopup.show({
          template: '<b style="align:center">' + p.prd_name + '</b><br>' +
            'Digite el conteo manual ' +
            '<label class="item item-input"><input id="ordQrty" type="number" min="1" step="1"></label>',
          title: "<b>Conteo Manual</b>",
          buttons: [
            { text: "Cancelar", type: "cancel" },
            {
              text: "Aceptar", type: "accent",
              onTap: function (e) {
                var cantidad = cantidadValida($("#ordQrty").val());
                if (!cantidad) {
                  $scope.showmessage("Ingrese una cantidad entera mayor que cero");
                  e.preventDefault(); return;
                }
                var factura = localStorage.getItem("cod_venta");
                var codigoProducto = p.prd_code;
                var ultimoId = null;
                var mensaje = null;
                connexionDatabase();
                db.transaction(function (tx) {
                  tx.executeSql(
                    "SELECT rowid AS detalle_rowid, qty, scan FROM detalle " +
                    "WHERE cod_venta = ? AND prd_code = ? ORDER BY rowid ASC",
                    [factura, codigoProducto],
                    function (tx, result) {
                      var pendientes = 0;
                      var filas = [];
                      for (var i = 0; i < result.rows.length; i++) {
                        var fila = result.rows.item(i);
                        var libre = Math.max(0, Number(fila.qty) - Number(fila.scan));
                        pendientes += libre;
                        filas.push({ id: fila.detalle_rowid, libre: libre });
                      }
                      if (!filas.length) { mensaje = "Producto no encontrado en la factura"; return; }
                      if (cantidad > pendientes) {
                        mensaje = "La cantidad ingresada excede el total pendiente del producto (" + pendientes + ")";
                        return;
                      }
                      var restante = cantidad;
                      filas.forEach(function (fila) {
                        if (restante <= 0 || fila.libre <= 0) return;
                        var agregar = Math.min(restante, fila.libre);
                        restante -= agregar;
                        ultimoId = fila.id;
                        tx.executeSql(
                          "UPDATE detalle SET scan = CAST(scan AS INTEGER) + ? " +
                          "WHERE rowid = ? AND cod_venta = ?",
                          [agregar, fila.id, factura]
                        );
                      });
                    }
                  );
                }, function (error) {
                  console.error("Error en conteo manual:", error);
                  $scope.showmessage("Error al guardar conteo manual");
                }, function () {
                  if (mensaje) { sonidoPepeneo("bad"); $scope.showmessage(mensaje); return; }
                  if (ultimoId !== null) {
                    text = "";
                    localStorage.setItem("last", String(codigoProducto));
                    localStorage.setItem("last_rowid_" + factura, String(ultimoId));
                    refrescarTarjetasProducto(codigoProducto);
                    sonidoPepeneo("good");
                  }
                });
              }
            }
          ]
        });
      };

      $scope.showmessage = function (mensaje) {
        var customTemplate = '<b style="align:center">' + mensaje + "</b><br>";
        $ionicPopup.show({
          template: customTemplate,
          title: "<b>Mensaje</b>",
          buttons: [
            {
              text: "Aceptar",
              type: "accent",
            },
          ],
        });
      };

      $scope.showAll = function (orden) {
        connexionDatabase();
        db.readTransaction(function (tx) {
          var sql2 = (orden == 1)
            ? "SELECT rowid AS detalle_rowid, * FROM detalle WHERE cod_venta = ? ORDER BY prd_name ASC"
            : "SELECT rowid AS detalle_rowid, * FROM detalle WHERE cod_venta = ? ORDER BY prd_name DESC";

          tx.executeSql(
            sql2,
            [localStorage.getItem("cod_venta")],
            function (tx, result) {
              var datosLeidos = [];
              for (var i = 0; i < result.rows.length; i++) {
                datosLeidos.push(result.rows.item(i));
              }
              console.table(datosLeidos);
              $scope.limite = 30;
              $scope.hasMore = result.rows.length > $scope.limite;

              if (result.rows.length > 0) {
                var arr = [];
                for (var i = 0; i < result.rows.length; i++) {
                  arr.push(result.rows.item(i));
                  if (i == result.rows.length - 1) {
                    $scope.pepeneo = alasql(
                      "SELECT * FROM ? WHERE cod_venta = " +
                        localStorage.getItem("cod_venta"),
                      [arr]
                    );
                    $scope.$apply();
                  }
                }
              } else {
                $scope.pepeneo.length = 0;
                var customTemplate = '<b style="align:center">La orden no presenta productos</b><br>';
                $ionicPopup.show({
                  template: customTemplate,
                  title: "<b>Mensaje</b>",
                  buttons: [{ text: "Aceptar", type: "accent" }]
                });
              }
            },
            function (tx, error) {
              alert(error.message);
            }
          );
        });
      };

      $scope.faltantes = function (orden) {
        connexionDatabase();
        db.readTransaction(function (tx) {
          var sql2 = (orden == 1)
            ? "SELECT rowid AS detalle_rowid, * FROM detalle WHERE cod_venta = ? AND oculto=1 ORDER BY prd_name ASC"
            : "SELECT rowid AS detalle_rowid, * FROM detalle WHERE cod_venta = ? AND oculto=1 ORDER BY prd_name DESC";

          tx.executeSql(
            sql2,
            [localStorage.getItem("cod_venta")],
            function (tx, result) {
              $scope.limite = 30;
              $scope.hasMore = result.rows.length > $scope.limite;

              if (result.rows.length > 0) {
                var arr = [];
                for (var i = 0; i < result.rows.length; i++) {
                  arr.push(result.rows.item(i));
                  if (i == result.rows.length - 1) {
                    $scope.pepeneo = alasql(
                      "SELECT * FROM ? WHERE cod_venta = " +
                        localStorage.getItem("cod_venta"),
                      [arr]
                    );
                    $scope.$apply();
                  }
                }
              } else {
                $scope.pepeneo.length = 0;
                var customTemplate = '<b style="align:center">La orden no presenta productos faltantes</b><br>';
                $ionicPopup.show({
                  template: customTemplate,
                  title: "<b>Mensaje</b>",
                  buttons: [{ text: "Aceptar", type: "accent" }]
                });
              }
            },
            function (tx, error) {
              alert(error.message);
            }
          );
        });
      };

      $scope.scan = function () {
        var barcodeEscaneado = text.trim();
        text = "";
        if (!barcodeEscaneado) return;
        var factura = localStorage.getItem("cod_venta");
        if (!factura) { $scope.showmessage("No hay factura seleccionada"); return; }

        var filaEscaneada = null;
        var estado = "no_encontrado";
        var parametros = [barcodeEscaneado, barcodeEscaneado, barcodeEscaneado,
          barcodeEscaneado, barcodeEscaneado, factura];
        var coincide = "(barcode = ? OR barcode2 = ? OR barcode3 = ? OR " +
          "barcode4 = ? OR barcode5 = ?) AND cod_venta = ?";
        connexionDatabase();

        db.transaction(function (tx) {
          tx.executeSql(
            "SELECT rowid AS detalle_rowid, * FROM detalle WHERE " + coincide +
            " AND CAST(scan AS INTEGER) < CAST(qty AS INTEGER) " +
            "ORDER BY rowid ASC LIMIT 1",
            parametros,
            function (tx, result) {
              if (result.rows.length) {
                filaEscaneada = result.rows.item(0);
                tx.executeSql(
                  "UPDATE detalle SET scan = COALESCE(CAST(scan AS INTEGER),0) + 1 " +
                  "WHERE rowid = ? AND cod_venta = ?",
                  [filaEscaneada.detalle_rowid, factura],
                  function (tx, updated) {
                    estado = updated.rowsAffected === 1 ? "ok" : "sin_actualizar";
                  }
                );
              } else {
                tx.executeSql(
                  "SELECT rowid FROM detalle WHERE " + coincide + " LIMIT 1",
                  parametros,
                  function (tx, found) {
                    estado = found.rows.length ? "exceso" : "no_encontrado";
                  }
                );
              }
            }
          );
        }, function (error) {
          console.error("Error SQL al escanear:", error);
          sonidoPepeneo("bad");
          $scope.showmessage("No se pudo actualizar el producto escaneado");
        }, function () {
          if (estado === "ok" && filaEscaneada) {
            guardarUltimaTarjeta(filaEscaneada);
            refrescarTarjeta(filaEscaneada.detalle_rowid, true);
            sonidoPepeneo("good");
          } else if (estado === "exceso") {
            sonidoPepeneo("bad");
            $scope.showmessage("Producto Agregado en Exceso: todas las tarjetas ya están completas");
          } else if (estado === "sin_actualizar") {
            sonidoPepeneo("bad");
            $scope.showmessage("El producto no se actualizó al escanear");
          } else {
            db.readTransaction(function (tx) {
              tx.executeSql("SELECT * FROM productos WHERE barcode = ? LIMIT 1",
                [barcodeEscaneado], function (tx, result) {
                  sonidoPepeneo("notfound");
                  if (result.rows.length) {
                    $scope.showmessage(result.rows.item(0).nombre + " no está en el pedido");
                  } else {
                    $scope.showmessage("El código " + barcodeEscaneado +
                      " no se encontró entre los productos");
                  }
                }, function (tx, error) {
                  console.error("Error buscando código en productos:", error);
                });
            });
          }
        });
      };

      $scope.$parent.showHeader();
      $scope.$parent.clearFabs();
      $scope.$parent.setHeaderFab("left");

      $scope.getDetalle = function (orden) {
        if (localStorage.getItem("cod_venta") != null) {
          var idVenta = localStorage.getItem("cod_venta");
          connexionDatabase();
          db.readTransaction(function (tx) {
            var sql =
              "SELECT rowid AS detalle_rowid, * FROM detalle WHERE cod_venta = ? ORDER BY prd_name ASC";
            tx.executeSql(
              sql,
              [idVenta],
              (tx, resultSet) => {
                if (resultSet.rows.length > 0) {
                  db.readTransaction(function (tx) {
                    var sql2 = (orden == 1)
                      ? "SELECT rowid AS detalle_rowid, * FROM detalle WHERE cod_venta = ? AND scan > qty ORDER BY prd_name ASC"
                      : "SELECT rowid AS detalle_rowid, * FROM detalle WHERE cod_venta = ? AND scan > qty ORDER BY prd_name DESC";

                    tx.executeSql(
                      sql2,
                      [idVenta],
                      function (tx, result) {
                        $scope.limite = 30;
                        $scope.hasMore = result.rows.length > $scope.limite;

                        if (result.rows.length > 0) {
                          var arr = [];
                          for (var i = 0; i < result.rows.length; i++) {
                            arr.push(result.rows.item(i));
                            if (i == result.rows.length - 1) {
                              $scope.pepeneo = alasql(
                                "SELECT * FROM ? WHERE cod_venta = " +
                                  idVenta +
                                  " and scan > qty",
                                [arr]
                              );
                              $timeout(function () {
                                ionicMaterialMotion.fadeSlideIn({
                                  selector: ".animate-fade-slide-in .item",
                                });
                              }, 200);
                            }
                          }
                        } else {
                          $scope.pepeneo.length = 0;
                          var customTemplate = '<b style="align:center">La orden no presenta errores</b><br>';
                          $ionicPopup.show({
                            template: customTemplate,
                            title: "<b>Mensaje</b>",
                            buttons: [{ text: "Aceptar", type: "accent" }]
                          });
                        }
                      },
                      function (tx, error) {
                        alert(error.message);
                      }
                    );
                  });
                } else {
                  $ionicLoading.show({ template: "Cargando productos..." });
                  pepeneoService
                    .listarProductos(idVenta)
                    .then(function (response) {
                      $ionicLoading.hide();
                      if (typeof response == "string") {
                        $scope.pepeneo = [];
                        var mensaje = response.split(":");
                        alert(mensaje[0]);
                        $state.go("app.home");
                      } else {
                        var det = alasql(
                          "SELECT * FROM ? WHERE cod_venta = " +
                            idVenta +
                            " ORDER BY prd_name ASC",
                          [response]
                        );

                        $scope.limite = 30;
                        $scope.hasMore = det.length > $scope.limite;

                        // ========================================================
                        // INSERCIÓN SEGURA CON PARÁMETROS (?, ?, ...)
                        // Soluciona el error de sintaxis al tener comillas o caracteres especiales
                        // ========================================================
                        connexionDatabase();
                        db.transaction(function (tx) {
                          var sqlInsert = "INSERT INTO detalle(cod_venta, prd_code, prd_name, qty, barcode, scan, precio, oculto, " +
                                          "barcode2, barcode3, barcode4, barcode5, ubicacionBodega, ubicacionBodega2, " +
                                          "ubicacionBodega3, ubicacionBodega4, ubicacionBodega5, lote, existenciaLote, fechaExpiracion) " +
                                          "VALUES (?, ?, ?, ?, ?, ?, ?, '0', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";

                          det.forEach(function (item) {
                            tx.executeSql(sqlInsert, [
                              item.cod_venta,
                              item.prd_code,
                              unescape(item.prd_name || ""),
                              item.qty,
                              item.barcode,
                              item.scan,
                              item.precio,
                              item.barcode2 || "",
                              item.barcode3 || "",
                              item.barcode4 || "",
                              item.barcode5 || "",
                              item.ubicacionBodega || "",
                              item.ubicacionBodega2 || "",
                              item.ubicacionBodega3 || "",
                              item.ubicacionBodega4 || "",
                              item.ubicacionBodega5 || "",
                              item.lote || "",
                              item.existenciaLote || "",
                              item.fechaExpiracion || ""
                            ]);
                          });
                        }, function (err) {
                          $ionicLoading.hide();
                          console.error("Error al insertar detalles en SQLite:", err);
                          alert("Error al guardar los productos en la base de datos local: " + err.message);
                        }, function () {
                          $ionicLoading.hide();
                          console.log("OK - Detalle y nuevos campos actualizados de forma segura");
                          $scope.showAll(1);
                        });

                        $timeout(function () {
                          ionicMaterialMotion.fadeSlideIn({
                            selector: ".animate-fade-slide-in .container-detail",
                          });
                        }, 200);
                      }
                    })
                    .catch(function (error) {
                      $ionicLoading.hide();
                      if (error.data && typeof error.data === "string") {
                        $scope.pepeneo = [];
                        var mensaje = error.data.split(":");
                        alert(mensaje[0]);
                        $state.go("app.home");
                      } else {
                        alert("Error al obtener el listado");
                        console.error("Fallo al listar productos:", error);
                      }
                    });
                }
              },
              function (tx, error) {
                alert(error);
              }
            );
          });
        } else {
          $state.go("app.ordenes");
          alert("La ultima orden ya fue enviada");
        }
      };

      $scope.getIncompleto = function (orden) {
        if (localStorage.getItem("cod_venta") != null) {
          var idVenta = localStorage.getItem("cod_venta");
          connexionDatabase();
          db.readTransaction(function (tx) {
            var sql = (orden == 1)
              ? "SELECT rowid AS detalle_rowid, * FROM detalle WHERE cod_venta = " + idVenta + " and scan < qty AND oculto=0 ORDER BY prd_name ASC"
              : "SELECT rowid AS detalle_rowid, * FROM detalle WHERE cod_venta = " + idVenta + " and scan < qty AND oculto=0 ORDER BY prd_name DESC";

            tx.executeSql(sql, [], (tx, resultSet) => {
              if (resultSet.rows.length > 0) {
                $scope.limite = 30;
                $scope.hasMore = resultSet.rows.length > $scope.limite;
                var arr = [];
                $scope.pepeneo = [];
                for (var w = 0; w < resultSet.rows.length; w++) {
                  arr.push(resultSet.rows.item(w));
                  if (w == resultSet.rows.length - 1) {
                    $scope.pepeneo = alasql(
                      "SELECT * FROM ? WHERE cod_venta = " +
                        idVenta +
                        " and scan < qty",
                      [arr]
                    );
                    $scope.$apply();
                  }
                }
              } else {
                $scope.pepeneo.length = 0;
                var customTemplate = '<b style="align:center">Cero productos por pepenar</b><br>';
                $ionicPopup.show({
                  template: customTemplate,
                  title: "<b>Mensaje</b>",
                  buttons: [{ text: "Aceptar", type: "accent" }]
                });
              }
            });
          });
        }
      };

      $scope.getItemError = function (orden) {
        connexionDatabase();
        db.readTransaction(function (tx) {
          var sql2 = (orden == 1)
            ? "SELECT rowid AS detalle_rowid, * FROM detalle WHERE cod_venta = ? AND scan > qty ORDER BY prd_name ASC"
            : "SELECT rowid AS detalle_rowid, * FROM detalle WHERE cod_venta = ? AND scan > qty ORDER BY prd_name DESC";

          tx.executeSql(
            sql2,
            [localStorage.getItem("cod_venta")],
            function (tx, result) {
              $scope.limite = 30;
              $scope.hasMore = result.rows.length > $scope.limite;
              if (result.rows.length > 0) {
                var arr = [];
                for (var i = 0; i < result.rows.length; i++) {
                  arr.push(result.rows.item(i));
                  if (i == result.rows.length - 1) {
                    $scope.pepeneo = alasql(
                      "SELECT * FROM ? WHERE cod_venta = " +
                        localStorage.getItem("cod_venta") +
                        " and scan > qty",
                      [arr]
                    );
                    $timeout(function () {
                      ionicMaterialMotion.fadeSlideIn({
                        selector: ".animate-fade-slide-in .item",
                      });
                    }, 200);
                  }
                }
              } else {
                $scope.pepeneo.length = 0;
                var customTemplate = '<b style="align:center">La orden no presenta errores</b><br>';
                $ionicPopup.show({
                  template: customTemplate,
                  title: "<b>Mensaje</b>",
                  buttons: [{ text: "Aceptar", type: "accent" }]
                });
              }
            },
            function (tx, error) {
              alert(error.message);
            }
          );
        });
      };

      $scope.resetPepeneo = function () {
        var customTemplate = "¿Seguro que quieres reiniciar el conteo?";
        $ionicPopup.show({
          template: customTemplate,
          title: "<b>Reiniciar Conteo</b>",
          buttons: [
            { text: "Cancelar", type: "cancel", onTap: function (e) {} },
            {
              text: "Aceptar",
              type: "accent",
              onTap: function (e) {
                connexionDatabase();
                db.transaction(function (tx) {
                  var query = "UPDATE detalle SET scan = 0, oculto=0 WHERE cod_venta = ?";
                  tx.executeSql(
                    query,
                    [localStorage.getItem("cod_venta")],
                    function (tx, result) {
                      $scope.pepeneo.length = 0;
                      var customTemplate = "La lista se reinicio con exito";
                      $ionicPopup.show({
                        template: customTemplate,
                        title: "<b>Mensaje</b>",
                        buttons: [{ text: "OK", type: "accent", onTap: function (e) {} }]
                      });
                    },
                    function (tx, error) {
                      alert(error.message);
                    }
                  );
                });
              },
            },
          ],
        });
      };

      $scope.ocultarItem = function (key, p) {
        $ionicPopup.show({
          template: "¿Seguro que quieres ocultar el producto? No se mostrará en la lista por pepenar.",
          title: "<b>Faltante</b>",
          buttons: [
            { text: "Cancelar", type: "cancel" },
            {
              text: "Aceptar", type: "accent",
              onTap: function () {
                var filaId = p.detalle_rowid;
                if (filaId === undefined || filaId === null) {
                  $scope.showmessage("No se identificó la tarjeta. Recargue la lista");
                  return;
                }
                connexionDatabase();
                db.transaction(function (tx) {
                  tx.executeSql(
                    "UPDATE detalle SET oculto = 1 WHERE rowid = ? AND cod_venta = ?",
                    [filaId, localStorage.getItem("cod_venta")]
                  );
                }, function (error) {
                  console.error("No se pudo ocultar la tarjeta:", error);
                  $scope.showmessage("Error al marcar producto faltante");
                }, function () {
                  $scope.$evalAsync(function () {
                    var indice = $scope.pepeneo.findIndex(function (elemento) {
                      return String(elemento.detalle_rowid) === String(filaId);
                    });
                    if (indice !== -1) $scope.pepeneo.splice(indice, 1);
                  });
                });
              }
            }
          ]
        });
      };

      $scope.loadMore = function () {
        $scope.$broadcast("scroll.infiniteScrollComplete");
        if ($scope.pepeneo.length > $scope.limite) {
          $scope.limite += 30;
          $scope.$broadcast("scroll.refreshComplete");
          $scope.hasMore = true;
          if ($scope.limite > $scope.pepeneo.length) {
            $scope.hasMore = false;
          }
        } else {
          $scope.hasMore = false;
        }
      };

      $scope.getLast = function () {
        var factura = localStorage.getItem("cod_venta");
        var ultimoRowid = localStorage.getItem("last_rowid_" + factura);
        var ultimoCodigo = localStorage.getItem("last");
        if (!ultimoRowid && !ultimoCodigo) {
          $scope.showmessage("No se encontró registro de último escaneo");
          return;
        }
        connexionDatabase();
        db.readTransaction(function (tx) {
          var sql, parametros;
          if (ultimoRowid) {
            sql = "SELECT rowid AS detalle_rowid, * FROM detalle " +
              "WHERE rowid = ? AND cod_venta = ? LIMIT 1";
            parametros = [ultimoRowid, factura];
          } else {
            sql = "SELECT rowid AS detalle_rowid, * FROM detalle " +
              "WHERE prd_code = ? AND cod_venta = ? ORDER BY rowid LIMIT 1";
            parametros = [ultimoCodigo, factura];
          }
          tx.executeSql(sql, parametros, function (tx, result) {
            if (result.rows.length) {
              var fila = result.rows.item(0);
              $scope.$evalAsync(function () { $scope.pepeneo = [fila]; });
            } else {
              $scope.showmessage("No hay datos de la última tarjeta escaneada");
            }
          }, function (tx, error) {
            console.error("Error consultando último escaneo:", error);
          });
        });
      };

      $scope.$on("$ionicView.enter", function (e) {
        $scope.pepeneo = [];
        limpiarLogsPepeneo().catch(function (e) {
          console.warn("[PEPENEO LOG] No se pudo depurar el historial:", e);
        });
        $scope.getDetalle();
        $scope.hasMore = true;

        var idVenta = localStorage.getItem("cod_venta");
        if (idVenta != null) {
          var inicioGuardado = inicioLocalPepeneo(idVenta);
          console.info("[PEPENEO] Inicio local de factura " + idVenta + ": " +
            formatoHoraPrueba(inicioGuardado));
          connexionDatabase();
          db.readTransaction(function (tx) {
            tx.executeSql(
              "SELECT id_cliente FROM ordenes WHERE cod_venta = ? LIMIT 1",
              [idVenta],
              function (tx, result) {
                if (result.rows.length > 0) {
                  var sucursalReal = result.rows.item(0).id_cliente;
                  localStorage.setItem("sucursal", sucursalReal);
                  console.log("Sucursal (id_cliente) actualizada a:", sucursalReal);
                }

                var llaveControl = "pepeneo_iniciado_" + idVenta;
                if (localStorage.getItem(llaveControl) === null) {
                  $scope.iniciarPepeneo(llaveControl);
                } else {
                  console.log("El tiempo ya corría para la orden: " + idVenta);
                }
              }, function (tx, error) {
                console.error("Error consultando id_cliente en SQLite:", error);
              }
            );
          });
        }
      });

      $scope.ordenar = function (orden, filtro) {
        if (orden != "" && filtro != "") {
          if (filtro == 1) {
            $scope.showAll(orden);
          } else if (filtro == 2) {
            $scope.getIncompleto(orden);
          } else if (filtro == 3) {
            $scope.getItemError(orden);
          } else {
            $scope.faltantes(orden);
          }
        }
      };

      $scope.cargarProductos = function (filtro, orden) {
        if (filtro != "") {
          var n_orden = orden != "" ? orden : 1;
          if (filtro == 1) {
            $scope.showAll(n_orden);
          } else if (filtro == 2) {
            $scope.getIncompleto(n_orden);
          } else if (filtro == 3) {
            $scope.getItemError(n_orden);
          } else if (filtro == 4) {
            $scope.faltantes(n_orden);
          } else if (filtro == 5) {
            $scope.resetPepeneo();
            $scope.filtro = "";
          } else if (filtro == 6) {
            $scope.getLast();
            $scope.filtro = "";
          }
        }
      };

      $scope.iniciarPepeneo = function (llaveControl) {
        pepeneoService
          .iniciarPepeneo()
          .then(function (res) {
            console.log("Pepeneo iniciado:", res);
            localStorage.setItem(llaveControl, "true");
          })
          .catch(function (err) {
            console.error("Fallo al iniciar:", err);
          });
      };

      $scope.$on("$destroy", function () {
        if (window.verLogsPepeneo === mostrarLogsPepeneo) {
          delete window.verLogsPepeneo;
          delete window.exportarLogsPepeneo;
          delete window.limpiarLogsAntiguosPepeneo;
        }
        console.log("PANTALLA DESTRUYENDO - DETENIENDO REFRESCO");
        pepeneoService.stopAutoRefresh();
      });
    }
  );
angular
  .module("starter")
  .controller(
    "detalleInvMuertoCtrl",
    function (
      $ionicScrollDelegate,
      $cordovaFile,
      $anchorScroll,
      $location,
      $rootScope,
      $ionicPopup,
      $state,
      $ionicHistory,
      $scope,
      $stateParams,
      $ionicLoading,
      $timeout,
      $http,
      ionicMaterialInk,
      ionicMaterialMotion,
      pepeneoService
    ) {

      // ============================================================
      // COMPRA SELECCIONADA
      // ============================================================

      var idCompra =
        $stateParams.idCompra ||
        localStorage.getItem("cod_compra_muerto");

      console.log("==========================================");
      console.log("COMPRA SELECCIONADA:", idCompra);
      console.log("==========================================");


      // ============================================================
      // VARIABLES
      // ============================================================

      $scope.datosInventario = {
        compra: idCompra,
        productos: []
      };

      $scope.productos = [];

      $scope.hasMore = false;
      $scope.limite = 30;
      $scope.orden = "";
      $scope.filtro = "";
      $scope.searchWord = "";

      var textScanner = "";


      // ============================================================
      // REFRESCAR SCROLL
      // ============================================================

      function refreshScroll() {

        $timeout(function () {

          try {
            $ionicScrollDelegate.resize();
          } catch (e) {
            console.error("Error actualizando scroll:", e);
          }

        }, 150);
      }


      // ============================================================
      // OBTENER VALOR DE UN CAMPO
      // ============================================================

      function obtenerPrimerValor(item, campos, valorDefault) {

        if (!item) {
          return valorDefault;
        }

        for (var i = 0; i < campos.length; i++) {

          var campo = campos[i];

          if (
            item[campo] !== undefined &&
            item[campo] !== null &&
            item[campo] !== ""
          ) {
            return item[campo];
          }
        }

        return valorDefault;
      }


      // ============================================================
      // DETERMINAR SI PARECE PRODUCTO
      // ============================================================

      function esProducto(item) {

        if (
          !item ||
          typeof item !== "object" ||
          angular.isArray(item)
        ) {
          return false;
        }

        return (
          item.codigoProducto !== undefined ||
          item.codigo_producto !== undefined ||
          item.cod_producto !== undefined ||
          item.codProducto !== undefined ||
          item.prd_code !== undefined ||
          item.producto !== undefined ||
          item.prod !== undefined ||
          item.nombreProducto !== undefined ||
          item.nombre_producto !== undefined ||
          item.prd_name !== undefined ||
          item.codigodebarra !== undefined ||
          item.codigoBarra !== undefined ||
          item.codigo_barra !== undefined ||
          item.codigo_barras !== undefined ||
          item.barcode !== undefined
        );
      }


      // ============================================================
      // NORMALIZAR PRODUCTO
      // ============================================================

     function normalizarProducto(item) {

       if (!item) {
         item = {};
       }

       console.log("PRODUCTO ORIGINAL:", item);


       var codigoProducto =
         item.id !== undefined ? item.id :
         item.codigoProducto !== undefined ? item.codigoProducto :
         item.CodigoProducto !== undefined ? item.CodigoProducto :
         item.codigo_producto !== undefined ? item.codigo_producto :
         item.cod_producto !== undefined ? item.cod_producto :
         item.prd_code !== undefined ? item.prd_code :
         null;


       codigoProducto =
         parseInt(
           codigoProducto,
           10
         );


       if (isNaN(codigoProducto)) {
         codigoProducto = null;
       }


       var nombreProducto =
         item.nombre !== undefined ? item.nombre :
         item.prod !== undefined ? item.prod :
         item.producto !== undefined ? item.producto :
         item.nombreProducto !== undefined ? item.nombreProducto :
         item.prd_name !== undefined ? item.prd_name :
         "";


       var codigoBarra =
         item.barcode !== undefined ? item.barcode :
         item.codigodebarra !== undefined ? item.codigodebarra :
         item.codigoBarra !== undefined ? item.codigoBarra :
         item.codigo_barra !== undefined ? item.codigo_barra :
         "";


       var cantidad =
         item.cant !== undefined ? item.cant :
         item.cantidad !== undefined ? item.cantidad :
         item.qty !== undefined ? item.qty :
         0;


       cantidad =
         parseFloat(cantidad);


       if (isNaN(cantidad)) {
         cantidad = 0;
       }


       var scan =
         item.recibidas !== undefined ? item.recibidas :
         item.scan !== undefined ? item.scan :
         0;


       scan =
         parseFloat(scan);


       if (isNaN(scan)) {
         scan = 0;
       }


       var oculto = 0;


       if (
         item.oculto !== undefined &&
         item.oculto !== null
       ) {

         oculto =
           parseInt(
             item.oculto,
             10
           );


         if (isNaN(oculto)) {
           oculto = 0;
         }
       }


       var productoNormalizado = {

         codigoProducto:
           codigoProducto,

         prod:
           nombreProducto,

         codigodebarra:
           codigoBarra,

         cantidad:
           cantidad,

         scan:
           scan,

         oculto:
           oculto,

         original:
           item
       };


       console.log(
         "PRODUCTO NORMALIZADO:",
         productoNormalizado
       );


       return productoNormalizado;
     }


      // ============================================================
      // BUSCAR PRODUCTOS EN RESPUESTA DEL ENDPOINT
      // ============================================================

      function obtenerProductosRespuesta(data) {

        console.log("==========================================");
        console.log("ANALIZANDO RESPUESTA DEL DETALLE");
        console.log(data);
        console.log("==========================================");


        if (
          data === undefined ||
          data === null
        ) {
          return [];
        }


        // ============================================================
        // RESPUESTAS MÁS COMUNES
        // ============================================================

        if (
          data.dataTable &&
          angular.isArray(data.dataTable)
        ) {

          console.log(
            "Productos encontrados en data.dataTable:",
            data.dataTable.length
          );

          return data.dataTable;
        }


        if (
          data.productos &&
          angular.isArray(data.productos)
        ) {

          console.log(
            "Productos encontrados en data.productos:",
            data.productos.length
          );

          return data.productos;
        }


        if (
          data.detalle &&
          angular.isArray(data.detalle)
        ) {

          console.log(
            "Productos encontrados en data.detalle:",
            data.detalle.length
          );

          return data.detalle;
        }


        if (
          data.data &&
          angular.isArray(data.data)
        ) {

          console.log(
            "Productos encontrados en data.data:",
            data.data.length
          );

          return data.data;
        }


        if (
          angular.isArray(data)
        ) {

          console.log(
            "La respuesta directamente es un array:",
            data.length
          );

          return data;
        }


        // ============================================================
        // BÚSQUEDA RECURSIVA
        // ============================================================

        var candidatos = [];


        function buscarArrays(nodo, ruta) {

          if (
            nodo === undefined ||
            nodo === null
          ) {
            return;
          }


          if (
            angular.isArray(nodo)
          ) {

            if (
              nodo.length > 0
            ) {

              var productos =
                nodo.filter(function (item) {
                  return esProducto(item);
                });


              if (
                productos.length > 0
              ) {

                candidatos.push({
                  ruta: ruta,
                  productos: productos,
                  cantidad: productos.length
                });
              }
            }


            for (
              var i = 0;
              i < nodo.length;
              i++
            ) {

              buscarArrays(
                nodo[i],
                ruta + "[" + i + "]"
              );
            }


            return;
          }


          if (
            typeof nodo === "object"
          ) {

            for (
              var propiedad in nodo
            ) {

              if (
                nodo.hasOwnProperty(propiedad)
              ) {

                var nuevaRuta =
                  ruta
                    ? ruta + "." + propiedad
                    : propiedad;


                buscarArrays(
                  nodo[propiedad],
                  nuevaRuta
                );
              }
            }
          }
        }


        buscarArrays(
          data,
          "respuesta"
        );


        if (
          candidatos.length > 0
        ) {

          candidatos.sort(
            function (a, b) {
              return b.cantidad - a.cantidad;
            }
          );


          console.log(
            "Productos encontrados automáticamente en:",
            candidatos[0].ruta
          );

          console.log(
            "Cantidad:",
            candidatos[0].cantidad
          );

          console.log(
            candidatos[0].productos
          );


          return candidatos[0].productos;
        }


        console.error(
          "No se identificó ningún listado de productos en la respuesta:"
        );

        console.error(data);


        return [];
      }


      // ============================================================
      // CARGAR DETALLE DE COMPRA
      // ============================================================

      $scope.cargarDetalleCompra =
        function () {

          idCompra =
            $stateParams.idCompra ||
            localStorage.getItem(
              "cod_compra_muerto"
            );


          if (
            idCompra === undefined ||
            idCompra === null ||
            String(idCompra).trim() === ""
          ) {

            $scope.showmessage(
              "No se encontró la compra seleccionada."
            );

            return;
          }


          $scope.datosInventario.compra =
            idCompra;


          console.log(
            "=========================================="
          );

          console.log(
            "CARGANDO DETALLE DE COMPRA"
          );

          console.log(
            "Compra:",
            idCompra
          );

          console.log(
            "=========================================="
          );


          $ionicLoading.show({
            template:
              "Cargando productos..."
          });


          // ============================================================
          // AQUÍ SE ENVÍA LA COMPRA AL SERVICE
          // ============================================================

          pepeneoService
            .obtenerDetalleCompra(idCompra)

            .then(function (data) {

              console.log(
                "=========================================="
              );

              console.log(
                "RESPUESTA COMPLETA DEL ENDPOINT"
              );

              console.log(data);

              console.log(
                "=========================================="
              );


              var productosApi =
                obtenerProductosRespuesta(
                  data
                );


              console.log(
                "PRODUCTOS RECIBIDOS:",
                productosApi
              );


              var productosNormalizados =
                productosApi.map(
                  function (item) {

                    return normalizarProducto(
                      item
                    );
                  }
                );


              $scope.$applyAsync(
                function () {

                  $scope.datosInventario.productos =
                    productosNormalizados;


                  $scope.showAll(1);


                  console.log(
                    "=========================================="
                  );

                  console.log(
                    "PRODUCTOS NORMALIZADOS:"
                  );

                  console.log(
                    $scope.datosInventario.productos
                  );

                  console.log(
                    "TOTAL:",
                    $scope.datosInventario.productos.length
                  );

                  console.log(
                    "=========================================="
                  );


                  if (
                    $scope.datosInventario.productos.length ===
                    0
                  ) {

                    $scope.showmessage(
                      "No se encontraron productos para la compra #" +
                        idCompra
                    );
                  }
                }
              );

            })

            .catch(function (error) {

              console.error(
                "=========================================="
              );

              console.error(
                "ERROR CARGANDO DETALLE"
              );

              console.error(error);

              console.error(
                "=========================================="
              );


              $scope.$applyAsync(
                function () {

                  $scope.showmessage(
                    "No fue posible cargar el detalle de la compra #" +
                      idCompra
                  );
                }
              );

            })

            .finally(function () {

              $scope.$applyAsync(
                function () {

                  $ionicLoading.hide();


                  $scope.$broadcast(
                    "scroll.refreshComplete"
                  );


                  refreshScroll();
                }
              );
            });
        };


      // ============================================================
      // ESCÁNER FÍSICO
      // ============================================================

      $(document)
        .off(
          "keypress.detalleInvMuerto"
        );


      $(document)
        .on(
          "keypress.detalleInvMuerto",
          function (event) {

            if (
              event.keyCode === 13
            ) {

              event.preventDefault();


              var codigo =
                textScanner.trim();


              textScanner = "";


              if (
                codigo !== ""
              ) {

                $scope.$applyAsync(
                  function () {

                    $scope.scanInput(
                      codigo
                    );
                  }
                );
              }

            } else {

              textScanner +=
                String.fromCharCode(
                  event.keyCode
                );
            }
          }
        );


      // ============================================================
      // AL ENTRAR A LA VISTA
      // ============================================================

      $scope.$on(
        "$ionicView.enter",
        function () {

          idCompra =
            $stateParams.idCompra ||
            localStorage.getItem(
              "cod_compra_muerto"
            );


          console.log(
            "Compra al entrar:",
            idCompra
          );


          $scope.datosInventario.compra =
            idCompra;


          if (
            idCompra === undefined ||
            idCompra === null ||
            String(idCompra).trim() === ""
          ) {

            $scope.showmessage(
              "No se encontró la compra seleccionada."
            );

            return;
          }


          $scope.cargarDetalleCompra();
        }
      );


      // ============================================================
      // ESCANEAR PRODUCTO
      // ============================================================

      $scope.scanInput =
        function (codigoLeido) {

          if (!codigoLeido) {
            return;
          }


          codigoLeido =
            String(codigoLeido)
              .trim();


          var productoEncontrado =
            null;


          for (
            var i = 0;
            i <
            $scope.datosInventario.productos.length;
            i++
          ) {

            var item =
              $scope.datosInventario.productos[i];


            var codigoBarra =
              String(
                item.codigodebarra ||
                ""
              ).trim();


            var codigoProducto =
              String(
                item.codigoProducto ||
                ""
              ).trim();


            if (
              codigoBarra ===
                codigoLeido ||
              codigoProducto ===
                codigoLeido
            ) {

              productoEncontrado =
                item;

              break;
            }
          }


          if (
            productoEncontrado
          ) {

            productoEncontrado.scan +=
              1;


            if (
              productoEncontrado.scan >
              productoEncontrado.cantidad
            ) {

              $scope.showmessage(
                productoEncontrado.prod +
                  " (" +
                  codigoLeido +
                  ") agregado en exceso."
              );
            }


            refreshScroll();

          } else {

            $scope.showmessage(
              "El código de barra " +
                codigoLeido +
                " no pertenece a ningún producto de esta compra."
            );
          }
        };


      // ============================================================
      // INGRESO MANUAL
      // ============================================================

      $scope.manualInput =
        function (
          key,
          p
        ) {

          var template =
            '<b style="text-align:center;display:block;">' +
            p.prod +
            "</b>" +

            '<span style="text-align:center;display:block;font-size:12px;color:gray;">' +
            "Código: " +
            p.codigoProducto +
            "</span><br>" +

            "Cantidad a sumar al conteo:" +

            '<label class="item item-input">' +

            '<input id="manualQty" type="number" min="1" placeholder="0">' +

            "</label>";


          $ionicPopup.show({

            template: template,

            title:
              "<b>Conteo Manual</b>",

            buttons: [

              {
                text: "Cancelar",
                type: "cancel"
              },

              {
                text: "Aceptar",
                type: "button-royal",

                onTap:
                  function () {

                    var cant =
                      parseInt(
                        $("#manualQty")
                          .val(),
                        10
                      );


                    if (
                      !isNaN(cant) &&
                      cant > 0
                    ) {

                      p.scan +=
                        cant;


                      if (
                        p.scan >
                        p.cantidad
                      ) {

                        $scope.showmessage(
                          "Producto agregado en exceso"
                        );
                      }


                      refreshScroll();
                    }
                  }
              }
            ]
          });
        };


      // ============================================================
      // QUITAR CONTEO
      // ============================================================

      $scope.resolver =
        function (p) {

          var template =
            '<b style="text-align:center;display:block;">' +
            p.prod +
            "</b><br>" +

            "Cantidad a remover:" +

            '<label class="item item-input">' +

            '<input id="removeQty" type="number" min="1" placeholder="0">' +

            "</label>";


          $ionicPopup.show({

            template: template,

            title:
              "<b>Quitar Conteo</b>",

            buttons: [

              {
                text:
                  "Cancelar",

                type:
                  "cancel"
              },

              {
                text:
                  "Quitar",

                type:
                  "button-assertive",

                onTap:
                  function () {

                    var cant =
                      parseInt(
                        $("#removeQty")
                          .val(),
                        10
                      );


                    if (
                      !isNaN(cant) &&
                      cant > 0
                    ) {

                      if (
                        cant >
                        p.scan
                      ) {

                        $scope.showmessage(
                          "La cantidad supera lo escaneado actualmente."
                        );

                      } else {

                        p.scan -=
                          cant;

                        refreshScroll();
                      }
                    }
                  }
              }
            ]
          });
        };


      // ============================================================
      // MARCAR FALTANTE
      // ============================================================

      $scope.ocultarItem =
        function (
          key,
          p
        ) {

          $ionicPopup
            .confirm({

              title:
                "<b>Marcar Faltante</b>",

              template:
                "¿Deseas marcar como faltante el producto: " +
                p.prod +
                "?",

              cancelText:
                "Cancelar",

              okText:
                "Aceptar"

            })

            .then(
              function (res) {

                if (res) {

                  p.oculto =
                    1;

                  refreshScroll();
                }
              }
            );
        };


      // ============================================================
      // MOSTRAR TODOS
      // ============================================================

      $scope.showAll =
        function (orden) {

          $scope.productos =
            $scope.datosInventario.productos.slice();


          if (
            String(orden) ===
            "1"
          ) {

            $scope.productos.sort(
              function (a, b) {

                return String(
                  a.prod || ""
                ).localeCompare(
                  String(
                    b.prod || ""
                  )
                );
              }
            );

          } else {

            $scope.productos.sort(
              function (a, b) {

                return String(
                  b.prod || ""
                ).localeCompare(
                  String(
                    a.prod || ""
                  )
                );
              }
            );
          }


          refreshScroll();
        };


      // ============================================================
      // INCOMPLETOS
      // ============================================================

      $scope.getIncompleto =
        function (orden) {

          $scope.productos =
            $scope.datosInventario.productos.filter(
              function (p) {

                return (
                  p.scan <
                    p.cantidad &&
                  p.oculto ===
                    0
                );
              }
            );


          if (
            String(orden) ===
            "1"
          ) {

            $scope.productos.sort(
              function (a, b) {

                return String(
                  a.prod || ""
                ).localeCompare(
                  String(
                    b.prod || ""
                  )
                );
              }
            );

          } else {

            $scope.productos.sort(
              function (a, b) {

                return String(
                  b.prod || ""
                ).localeCompare(
                  String(
                    a.prod || ""
                  )
                );
              }
            );
          }


          refreshScroll();
        };


      // ============================================================
      // PRODUCTOS CON EXCESO
      // ============================================================

      $scope.getItemError =
        function () {

          $scope.productos =
            $scope.datosInventario.productos.filter(
              function (p) {

                return (
                  p.scan >
                  p.cantidad
                );
              }
            );


          refreshScroll();
        };


      // ============================================================
      // FALTANTES
      // ============================================================

      $scope.faltantes =
        function () {

          $scope.productos =
            $scope.datosInventario.productos.filter(
              function (p) {

                return (
                  p.oculto ===
                  1
                );
              }
            );


          refreshScroll();
        };


      // ============================================================
      // REINICIAR PEPENEO
      // ============================================================

      $scope.resetPepeneo =
        function () {

          $ionicPopup
            .confirm({

              title:
                "<b>Reiniciar Conteos</b>",

              template:
                "¿Deseas reiniciar todos los conteos a 0?",

              cancelText:
                "Cancelar",

              okText:
                "Reiniciar"

            })

            .then(
              function (res) {

                if (res) {

                  $scope.datosInventario.productos.forEach(
                    function (p) {

                      p.scan =
                        0;

                      p.oculto =
                        0;
                    }
                  );


                  $scope.showAll(
                    1
                  );
                }
              }
            );
        };


      // ============================================================
      // FILTROS
      // ============================================================

      $scope.cargarProductos =
        function (
          filtro,
          orden
        ) {

          var n_orden =
            orden
              ? orden
              : 1;


          filtro =
            parseInt(
              filtro,
              10
            );


          if (
            filtro === 1
          ) {

            $scope.showAll(
              n_orden
            );

          } else if (
            filtro === 2
          ) {

            $scope.getIncompleto(
              n_orden
            );

          } else if (
            filtro === 3
          ) {

            $scope.getItemError();

          } else if (
            filtro === 4
          ) {

            $scope.faltantes();

          } else if (
            filtro === 5
          ) {

            $scope.resetPepeneo();

            $scope.filtro =
              "";

          } else {

            $scope.showAll(
              n_orden
            );
          }
        };


      // ============================================================
      // ORDENAR
      // ============================================================

      $scope.ordenar =
        function (
          orden,
          filtro
        ) {

          $scope.cargarProductos(
            filtro || 1,
            orden
          );
        };


      // ============================================================
      // REFRESH
      // ============================================================

      $scope.doRefresh =
        function () {

          $scope.cargarDetalleCompra();
        };


      // ============================================================
      // ENVIAR INVENTARIO
      // ============================================================

     $scope.sendInventario = function () {

       $ionicPopup.confirm({
         title: "<b>Enviar Inventario</b>",
         template:
           "¿Estás seguro de enviar la revisión de la compra #" +
           $scope.datosInventario.compra +
           "?",
         cancelText: "Cancelar",
         okText: "Enviar"
       }).then(function (confirmado) {

         if (!confirmado) {
           return;
         }

         var compra = parseInt(
           $scope.datosInventario.compra,
           10
         );

         if (isNaN(compra)) {
           $scope.showmessage(
             "El código de compra no es válido."
           );
           return;
         }

         var productosEnviar = [];

         for (
           var i = 0;
           i < $scope.datosInventario.productos.length;
           i++
         ) {

           var p =
             $scope.datosInventario.productos[i];

           var codigoProducto =
             parseInt(
               p.codigoProducto,
               10
             );

           var cantidad =
             parseFloat(
               p.scan
             );

           if (isNaN(codigoProducto)) {

             console.error(
               "Producto sin código:",
               p
             );

             $scope.showmessage(
               "El producto " +
               (p.prod || "") +
               " no tiene un código válido."
             );

             return;
           }

           if (isNaN(cantidad)) {
             cantidad = 0;
           }

           productosEnviar.push({
             codigoProducto: codigoProducto,
             cantidad: cantidad
           });
         }

         if (productosEnviar.length === 0) {

           $scope.showmessage(
             "No existen productos para enviar."
           );

           return;
         }

         var datosEnviar = {
           compra: compra,
           productos: productosEnviar
         };

         console.log(
           "=========================================="
         );

         console.log(
           "BODY FINAL actualizarRecibidas:"
         );

         console.log(
           JSON.stringify(
             datosEnviar,
             null,
             2
           )
         );

         console.log(
           "=========================================="
         );

         $ionicLoading.show({
           template: "Enviando inventario..."
         });

         pepeneoService
           .actualizarRecibidas(datosEnviar)
           .then(function (respuesta) {

             console.log(
               "=========================================="
             );

             console.log(
               "RESPUESTA DEL SERVIDOR:"
             );

             console.log(
               respuesta
             );

             console.log(
               JSON.stringify(
                 respuesta,
                 null,
                 2
               )
             );

             console.log(
               "=========================================="
             );

             var mensaje =
               "Inventario enviado exitosamente.";

             if (
               respuesta &&
               respuesta.mensaje
             ) {
               mensaje =
                 respuesta.mensaje;
             }

             if (
               respuesta &&
               respuesta.message
             ) {
               mensaje =
                 respuesta.message;
             }

             return $ionicPopup.alert({
               title: "<b>Inventario enviado</b>",
               template:
                 '<div style="text-align:center;">' +
                 mensaje +
                 "</div>"
             });

           })
           .then(function () {

             // Regresa a la pantalla anterior.
             $ionicHistory.goBack();

           })
           .catch(function (error) {

             console.error(
               "=========================================="
             );

             console.error(
               "ERROR ENVIANDO INVENTARIO"
             );

             console.error(
               "STATUS:",
               error.status
             );

             console.error(
               "RESPUESTA:",
               error.data
             );

             console.error(
               "BODY ENVIADO:"
             );

             console.error(
               JSON.stringify(
                 datosEnviar,
                 null,
                 2
               )
             );

             console.error(
               "=========================================="
             );

             var mensajeError =
               "No fue posible enviar el inventario.";

             if (
               error &&
               error.data
             ) {

               if (
                 error.data.message
               ) {
                 mensajeError =
                   error.data.message;
               } else if (
                 error.data.mensaje
               ) {
                 mensajeError =
                   error.data.mensaje;
               } else if (
                 error.data.title
               ) {
                 mensajeError =
                   error.data.title;
               }
             }

             $scope.showmessage(
               mensajeError
             );

           })
           .finally(function () {

             $ionicLoading.hide();

           });

       });
     };


      // ============================================================
      // MENSAJE
      // ============================================================

      $scope.showmessage =
        function (
          mensaje
        ) {

          $ionicPopup.alert({

            title:
              "<b>Mensaje</b>",

            template:
              '<div style="text-align:center;">' +
              mensaje +
              "</div>"
          });
        };


      // ============================================================
      // INFINITE SCROLL
      // ============================================================

      $scope.loadMore =
        function () {

          $scope.$broadcast(
            "scroll.infiniteScrollComplete"
          );


          $scope.limite +=
            30;
        };


      // ============================================================
      // DESTRUIR EVENTO DEL SCANNER
      // ============================================================

      $scope.$on(
        "$destroy",
        function () {

          $(document)
            .off(
              "keypress.detalleInvMuerto"
            );
        }
      );
    }
  );
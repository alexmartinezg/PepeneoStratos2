angular.module('consolidado.controllers', ['ngCordova'])

.controller('consolidadoCtrl', [
    '$scope',
    '$state',
    '$http',
    '$ionicLoading',
    'pepeneoService',
    'API_CONFIG',

    function (
        $scope,$state,
        $http,$ionicLoading,
        pepeneoService,
        API_CONFIG
    ) {

        $scope.ventas = [];
        $scope.categoriasConVentas = [];$scope.searchWord = '';
        $scope.moneda = localStorage.getItem('moneda');$scope.clientesSeleccionados = [];

        var categoriasOrdenadas = [
            "Impuesto",
            "cadena de frio",
            "dermatologico / Cosmeticos / Higiene",
            "Ahorropuntos",
            "leche / alimentos /formulas",
            "sin impuesto"
        ];

        function clasificarPedido(venta) {
            var textoOriginal = (
                venta.comentario ||
                venta.categoria ||
                ""
            ).toString();

            var textoMinusculas = textoOriginal
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .toLowerCase();

            var nuevaCategoria = "sin impuesto";

            if (
                textoMinusculas.includes("isv") ||
                textoMinusculas.includes("impuesto")
            ) {
                nuevaCategoria = "Impuesto";
            } else if (
                textoMinusculas.includes("refrigerado") ||
                textoMinusculas.includes("refrigeracion")
            ) {
                nuevaCategoria = "cadena de frio";
            } else if (
                textoMinusculas.includes("dermatologico") ||
                textoMinusculas.includes("cosmeticos")
            ) {
                nuevaCategoria = "dermatologico / Cosmeticos / Higiene";
            } else if (
                textoMinusculas.includes("ahorro punto") ||
                textoMinusculas.includes("ahorropuntos")
            ) {
                nuevaCategoria = "Ahorropuntos";
            } else if (
                textoMinusculas.includes("leche")
            ) {
                nuevaCategoria = "leche / alimentos /formulas";
            }

            venta.comentario_original = textoOriginal;
            venta.categoria_original = (venta.categoria || "").toString();
            venta.pertenece_a = nuevaCategoria;
            venta.categoria_clasificada = nuevaCategoria;
            venta.comentario = nuevaCategoria;
            venta.categoria = nuevaCategoria;

            console.log(
                "PEDIDO:",
                venta.cod_venta,
                "| CLIENTE:",
                venta.nombre || venta.nombre_cliente,
                "| CATEGORIA:",
                nuevaCategoria
            );

            return venta;
        }

        $scope.getVentas = function () {
            $scope.searchWord = '';$scope.clientesSeleccionados = [];

            var sucursal = API_CONFIG.sucursal_global;
            var esGA = localStorage.getItem('is_admin') || 0;

            var path =
                API_CONFIG.url +
                '/Pepeneo/listarFacturas?sucursal=' +
                sucursal +
                '&esGA=' +
                esGA;

            if (localStorage.getItem("desarrollo") == 1) {
                path = getServerPath() + 'motorista/productos_pepeneo?tipo=3';
            }

            $ionicLoading.show();

            pepeneoService
                .asegurarToken()
                .then(function () {
                    $http
                        .post(path, {})
                        .then(function (response) {
                            $ionicLoading.hide();

                            var data = response.data;
                            console.log("RESPUESTA:", data);

                            if (typeof data === 'string') {
                                $scope.ventas = [];$scope.categoriasConVentas = [];
                                var mensaje = data.split(":");
                                alert(mensaje[0]);
                                $state.go('app.home');
                                return;
                            }

                            if (!Array.isArray(data)) {
                                if (data && Array.isArray(data.data)) {
                                    data = data.data;
                                } else {
                                    alert("Respuesta inesperada del servidor");
                                    return;
                                }
                            }

                            var enviadas = JSON.parse(
                                localStorage.getItem('ordenes_enviadas') || "[]"
                            );

                            var filtradas = data
                                .filter(function (venta) {
                                    return !enviadas.includes(String(venta.cod_venta));
                                })
                                .map(function (venta) {
                                    return clasificarPedido(venta);
                                });

                            localStorage.setItem(
                                "ventas_originales",
                                JSON.stringify(filtradas)
                            );

                            var consolidadas = Object.create(null);

                            filtradas.forEach(function (venta) {
                                var categoria = venta.pertenece_a || 'sin impuesto';
                                var clave = String(venta.id_cliente) + '||' + String(venta.cod_venta);

                                if (Object.prototype.hasOwnProperty.call(consolidadas, clave)) {
                                    console.warn('Factura repetida en respuesta:', clave);
                                    return;
                                }

                                consolidadas[clave] = {
                                    clave: clave,
                                    id_cliente: venta.id_cliente,
                                    cod_venta: venta.cod_venta,
                                    nombre_cliente: venta.nombre || venta.nombre_cliente || '',
                                    categoria: categoria,
                                    pertenece_a: categoria,
                                    total: parseFloat(venta.total) || 0,
                                    cantidad_pedidos: 1,
                                    pedidos: [venta],
                                    codigos_pedidos: [venta.cod_venta]
                                };
                            });

                            $scope.ventas = Object.keys(consolidadas).map(function (clave) {
                                return consolidadas[clave];
                            });

                            $scope.categoriasConVentas = [];

                            categoriasOrdenadas.forEach(function (categoria) {
                                var ventasCategoria = $scope.ventas
                                    .filter(function (venta) {
                                        return venta.pertenece_a === categoria;
                                    })
                                    .sort(function (a, b) {
                                        return (a.nombre_cliente || "").localeCompare(
                                            b.nombre_cliente || ""
                                        );
                                    });

                                if (ventasCategoria.length > 0) {
                                    $scope.categoriasConVentas.push({
                                        categoria: categoria,
                                        ventas: ventasCategoria,
                                        cantidad: ventasCategoria.length
                                    });
                                }
                            });

                            console.log("======================================");
                            console.log("CATEGORIAS DIVIDIDAS:", $scope.categoriasConVentas);

                            $scope.categoriasConVentas.forEach(function (grupo) {
                                console.log("CATEGORIA:", grupo.categoria);
                                grupo.ventas.forEach(function (venta) {
                                    console.log(
                                        "   CLIENTE:",
                                        venta.nombre_cliente,
                                        "| PEDIDOS:",
                                        venta.codigos_pedidos.join(", "),
                                        "| TOTAL:",
                                        venta.total
                                    );
                                });
                            });
                        })
                        .catch(function (error) {
                            $ionicLoading.hide();
                            $scope.ventas = [];$scope.categoriasConVentas = [];
                            console.error(error);
                            alert("Error al obtener los pedidos");
                        });
                })
                .catch(function (error) {
                    $ionicLoading.hide();
                    console.error(error);
                    alert("Error de sesión: No se pudo validar tu acceso.");
                });
        };

        $scope.isSelected = function (cliente) {
            return $scope.clientesSeleccionados.some(function (c) {
                return c.clave === cliente.clave;
            });
        };

        $scope.toggleCliente = function (cliente) {
            var index = $scope.clientesSeleccionados.findIndex(function (c) {
                return c.clave === cliente.clave;
            });

            if (index > -1) {
                $scope.clientesSeleccionados.splice(index, 1);
                return;
            }

            if ($scope.clientesSeleccionados.length >= 6) {
                alert("Máximo 6 grupos");
                return;
            }

            $scope.clientesSeleccionados.push(cliente);
        };

        $scope.continuarRevision = function () {
            if ($scope.clientesSeleccionados.length < 2) {
                alert('Debes seleccionar minimo 2 facturas');
                return;
            }

            var clavesSeleccionadas = $scope.clientesSeleccionados.map(function (c) {
                return c.clave;
            });

            var facturasSeleccionadas = [];
            $scope.clientesSeleccionados.forEach(function (grupo) {
                (grupo.pedidos || []).forEach(function (factura) {
                    var clave = String(factura.id_cliente) + '||' + String(factura.cod_venta);
                    if (
                        clavesSeleccionadas.indexOf(clave) !== -1 &&
                        !facturasSeleccionadas.some(function (f) {
                            return String(f.id_cliente) === String(factura.id_cliente) &&
                                   String(f.cod_venta) === String(factura.cod_venta);
                        })
                    ) {
                        facturasSeleccionadas.push(factura);
                    }
                });
            });

            if (facturasSeleccionadas.length !== $scope.clientesSeleccionados.length) {
                console.error(
                    'La seleccion no coincide con las facturas:',
                    $scope.clientesSeleccionados,
                    facturasSeleccionadas
                );
                alert('No se pudo preparar la seleccion de facturas');
                return;
            }

            var ids = $scope.clientesSeleccionados
                .map(function (c) {
                    return c.id_cliente;
                })
                .filter(function (id, index, arr) {
                    return arr.findIndex(function (otro) {
                        return String(otro) === String(id);
                    }) === index;
                });

            var codigos = facturasSeleccionadas.map(function (f) {
                return f.cod_venta;
            });

            var mapaSucursales = {};
            facturasSeleccionadas.forEach(function (f) {
                if (f.cod_venta !== undefined && f.cod_venta !== null &&
                    f.id_cliente !== undefined && f.id_cliente !== null &&
                    String(f.id_cliente).trim() !== '') {
                    mapaSucursales[String(f.cod_venta).trim()] = String(f.id_cliente).trim();
                }
            });

            localStorage.setItem('clientes_revision_ids', JSON.stringify(ids));
            localStorage.setItem('facturas_revision_codigos', JSON.stringify(codigos));
            localStorage.setItem('facturas_revision_claves', JSON.stringify(clavesSeleccionadas));
            localStorage.setItem('grupos_revision', JSON.stringify($scope.clientesSeleccionados));
            localStorage.setItem('ventas_originales', JSON.stringify(facturasSeleccionadas));
            localStorage.setItem('mapa_sucursales', JSON.stringify(mapaSucursales));

            console.log('FACTURAS SELECCIONADAS:', codigos);
            console.log('MAPA SUCURSALES:', mapaSucursales);
            console.log(
                'TOTAL SELECCIONADO:',
                facturasSeleccionadas.reduce(function (suma, f) {
                    return suma + (parseFloat(f.total) || 0);
                }, 0)
            );

            $state.go('app.revisionPedidos');
        };

        $scope.$on('$ionicView.enter', function () {$scope.getVentas();
            $scope.$broadcast('scroll.refreshComplete');
        });
    }
]);
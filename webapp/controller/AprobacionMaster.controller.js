sap.ui.define([
    "cotemar/aprobacionprontospagos/controller/BaseController",
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "../model/formatter",
    "sap/m/MessageBox",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ui/export/Spreadsheet"
],
    /**
     * @param {typeof sap.ui.core.mvc.Controller} Controller
     */
    function (BaseController, Controller, JSONModel, formatter, MessageBox, Filter, FilterOperator, Spreadsheet) {
        "use strict";

        return BaseController.extend("cotemar.aprobacionprontospagos.controller.AprobacionMaster", {
            formatter: formatter,
            onInit: function () {
                this.getOwnerComponent().getRouter().navTo("AprobacionMaster", {}, true);
                this.getUserData()

                let oToolsData = {
                    isExportVisible: false,
                    startDate: null,
                    endDate: null
                }

                this.getOwnerComponent().getModel("oToolsModel").setData(oToolsData);

            },
            getUserData: function () {
                let sUrl = this.getBaseURL() + "/user-api/attributes"
                let settings = {
                    url: sUrl,
                    method: "GET",
                    timeout: 0,
                };
                $.ajax(settings).done(function (response) {
                    this.getOwnerComponent().getModel("userData").setData(response);
                    this.loadData();
                    this.user = response;
                    this.configurateRole(this.user);
                }.bind(this)).fail(function (error) {
                }.bind(this))
            },

            configurateRole: function (user) {
                let oModel = this.getOwnerComponent().getModel("aprobadores");
                let sPath = "/aprobador";
                let oFilter = new sap.ui.model.Filter("MAIL", sap.ui.model.FilterOperator.EQ, user.email);
            
                oModel.read(sPath, {
                    filters: [oFilter],
                    success: function (response) {
                        // Obtener el arreglo de aprobadores
                        let aprobador = response.results[0];
            
                        if (aprobador && aprobador.MAIL === user.email) {
                            // Verificar si el nivel del usuario es 4
                            if (aprobador.ID_NIVEL === 4) {
                                // Si el nivel del usuario es 4, setear isExportVisible en true
                                let oToolsModel = this.getOwnerComponent().getModel("oToolsModel");
                                oToolsModel.setProperty("/isExportVisible", true);
                            }
                        }
            
                    }.bind(this),
                    error: function (error) {
                        // Manejar el error
                        sap.m.MessageToast.show("Error al obtener los aprobadores");
                    }
                });
            },

            onPressPartidaAbierta: function (oEvent) {
                let oSolicitud = oEvent.getSource().getBindingContext("solicitudes").getObject();
                this.getOwnerComponent()
                    .getRouter()
                    .navTo("AprobacionDetail", {
                        idSolicitud: oSolicitud.ID_SOLICITUD,
                        idSolicitudVersion: oSolicitud.SOLICITUD_VERSION
                    });
                this.getView().getModel("appView").setProperty("/layout", "TwoColumnsMidExpanded");
            },
            loadData: function () {
                let oTable = this.byId("SolicitudesListTable");
                let userEmail = "|" + this.getOwnerComponent().getModel("userData").getData().email + "|"
                let aFilter = [new Filter("APROBADOR_ACTUAL", FilterOperator.Contains, userEmail), new Filter("ID_ESTADO", FilterOperator.EQ, 1)]
                let oSort = new sap.ui.model.Sorter("ID_SOLICITUD", true)
                oTable.bindItems({
                    path: "solicitudes>/solicitud",
                    template: this.byId("SolicitudesTableItemTemplate"),
                    templateShareable: true,
                    filters: aFilter,
                    sorter: oSort,
                    parameters: {
                        expand: "es",
                    }
                })
            },
            onSelectChange: function (oEvent) {
                let items = oEvent.getSource().getSelectedItems()
                let page = this.byId("dynamicPageId")
                if (items.length > 0) {
                    page.setShowFooter(true)
                } else {
                    page.setShowFooter(false)
                }
            }
            ,
            onApproveSelectedRequest: function (oEvent) {
                this.byId("SolicitudesListTable").setBusy(true)
                let oTable = this.byId("SolicitudesListTable");
                let aSolicitudes = oTable.getSelectedItems();
                let aPromises = this.preparePromiseRequest(aSolicitudes, "approveLevel");
                this.requestAction(aPromises, " solicitudes aprobadas exitosamente", "Hubo un error al aprobar las solicitudes")
            },
            onCancelSelectedRequest: function (oEvent) {
                this.byId("SolicitudesListTable").setBusy(true)
                let oTable = this.byId("SolicitudesListTable");
                let aSolicitudes = oTable.getSelectedItems();
                let aPromises = this.preparePromiseRequest(aSolicitudes, "cancel");
                this.requestAction(aPromises, " solicitudes canceladas exitosamente", "Hubo un error al cancelar las solicitudes")
            },
            onRejectSelectedRequest: function (oEvent) {
                this.byId("SolicitudesListTable").setBusy(true)
                let oTable = this.byId("SolicitudesListTable");
                let aSolicitudes = oTable.getSelectedItems();
                let aPromises = this.preparePromiseRequest(aSolicitudes, "reject");
                this.requestAction(aPromises, " solicitudes rechazadas exitosamente", "Hubo un error al rechazar las solicitudes")
            },
            preparePromiseRequest: function (aSolicitudes, sPath) {
                let aPromises = []
                let sUrl;
                let idSolicitud;
                let sReason = this.byId("reasonTextAreaID").getValue() + " (Masivo)"
                for (let i = 0; i < aSolicitudes.length; i++) {
                    idSolicitud = aSolicitudes[i].getBindingContext("solicitudes").getObject().ID_WORKFLOW
                    sUrl = this.getBaseURL() + "/api/applications/" + idSolicitud + "/" + sPath
                    aPromises.push(new Promise(
                        function (resolve, reject) {
                            $.ajax({
                                url: sUrl,
                                method: "PUT",
                                timeout: 0,
                                headers: {
                                    "Content-Type": "application/json"
                                },
                                data: JSON.stringify({
                                    reason: sReason
                                })
                            }).done(function (response) {
                                resolve(response)
                            }.bind(this)).fail(function (error) {
                                reject(error)
                            }.bind(this));
                        }.bind(this)))
                }
                return aPromises
            },
            onOpenMassiveActionDialogPress: function (oEvent) {
                var oView = this.getView();
                let sAction = oEvent.getSource().getProperty("text")
                oView.getModel("appView").setProperty("/titleDialog", sAction)
                let oDialog = this.getView().byId("ActionDialog");
                if (!oDialog) {
                    sap.ui.core.Fragment.load({
                        id: oView.getId(),
                        name: "cotemar.aprobacionprontospagos.view.fragments.ActionDialog",
                        controller: this,
                    }).then(function (oDialog) {
                        oView.addDependent(oDialog);
                        oDialog.open();
                        if (sAction === "Aprobar") {
                            this.byId("ActionDialogAcceptID").attachPress(this.onApproveSelectedRequest, this)
                        } else if (sAction === "Rechazar") {
                            this.byId("ActionDialogAcceptID").attachPress(this.onRejectSelectedRequest, this)
                        } else {
                            this.byId("ActionDialogAcceptID").attachPress(this.onCancelSelectedRequest, this)
                        }
                    }.bind(this));
                } else {
                    oDialog.open();
                    if (sAction === "Aprobar") {
                        this.byId("ActionDialogAcceptID").attachPress(this.onPressApprove, this)
                    } else if (sAction === "Rechazar") {
                        this.byId("ActionDialogAcceptID").attachPress(this.onPressReject, this)
                    } else {
                        this.byId("ActionDialogAcceptID").attachPress(this.onPressCancel, this)
                    }
                }
            },
            onCloseActionDialog: function () {
                this.getView().byId("ActionDialog").close();
                this.getView().byId("ActionDialog").destroy();
            },
            requestAction: function (aPromises, successText, errorText) {
                Promise.all(aPromises)
                    .then(function (response) {
                        this.byId("SolicitudesListTable").setBusy(false)
                        this.onCloseActionDialog()
                        this.getView().getModel("solicitudes").refresh()
                        MessageBox.success(aPromises.length + successText);
                        this.clearTable();
                    }.bind(this))
                    .catch(function (error) {
                        this.byId("SolicitudesListTable").setBusy(false)
                        MessageBox.error(errorText)
                    }.bind(this))

            },

            clearTable: function() {
                const oTable = this.byId("SolicitudesListTable");
                    oTable.removeSelections()

                const oPage = this.byId("dynamicPageId")
                      oPage.setShowFooter(false)
              
            },
            /*   prepareGetWorkFlowID: function (aSolicitudes) {
                  let aPromises = []
                  let idSolicitud, idEstado;
                  let sPath;
                  for (let i = 0; i < aSolicitudes.length; i++) {
                      idSolicitud = aSolicitudes[i].getBindingContext("solicitudes").getObject().ID_SOLICITUD
                      idEstado = aSolicitudes[i].getBindingContext("solicitudes").getObject().ID_ESTADO
                      sPath = "/estado_solicitud(ID_SOLICITUD=" + idSolicitud + ",ID_ESTADO=" + idEstado + ")"
                      aPromises.push(new Promise(
                          function (resolve, reject) {
                              this.getOwnerComponent().getModel("solicitudes").read(sPath, {
                                  urlParameters: {
                                      $expand: "es"
                                  },
                                  success: function (oData) {
                                      resolve(oData);
                                  },
                                  error: function (oResult) {
                                      reject(oResult);
                                  }
                              });
                          }.bind(this)))
                  }
                  return aPromises
              }, */
            /*           getWorkFlowID: function (aSolicitudes, actionPath, successText, errorText) {
                          this.byId("SolicitudesListTable").setBusy(true)
                          let aPromises = this.prepareGetWorkFlowID(aSolicitudes);
                          let aIDsWorkFlow = []
                          Promise.all(aPromises)
                              .then(function (response) {
                                  this.byId("SolicitudesListTable").setBusy(false)
                                  for (let i = 0; i < response.length; i++) {
                                      aIDsWorkFlow.push(response[i].es.ID_WORKFLOW)
                                  }
                                  let aPromisesActionRequest = this.preparePromiseRequest(aIDsWorkFlow, actionPath, successText, errorText);
                                  return aPromisesActionRequest
                              }.bind(this))
                              .catch(function (error) {
                                  this.byId("SolicitudesListTable").setBusy(false)
                                  MessageBox.error("Hubo un error al obtener las solicitudes de hana")
                              }.bind(this))
          
                      }
                      , */
            solicitudesFilter: function () {
                let oView = this.getView()
                let aFilter = []
                let oTable = oView.byId("SolicitudesListTable")
                let supplierValue = oView.byId("supplierInput").getValue();
                let supplier = supplierValue?.split("-")[0].trim();
                let society = oView.byId("societyCombo").getSelectedKey();
                let currency = oView.byId("currencyCombo").getSelectedKey();
                let request = oView.byId("requestInput").getValue();
                // Sociedad
                if (society) {
                    aFilter.push(new Filter("SOCIETY", FilterOperator.EQ, society));
                };
                // Proveedor
                if (supplier) {
                    aFilter.push(new Filter("SUPPLIER", FilterOperator.EQ, Number(supplier)));
                };
                // Moneda
                if (currency) {
                    aFilter.push(new Filter("MONEDA", FilterOperator.EQ, currency))
                };
                //Solicitud
                if (request) {
                    aFilter.push(new Filter("ID_SOLICITUD", FilterOperator.EQ, request))
                };

                oTable.getBinding("items").filter(aFilter)
            },

            onOpenExportDialog: function () {
                if (!this._oExcelDialog) {
                    this._oExcelDialog = sap.ui.xmlfragment("cotemar.aprobacionprontospagos.view.fragments.ExcelDialog", this);
                    this.getView().addDependent(this._oExcelDialog);
                }
                this._oExcelDialog.open();
            },

            onCloseExportDialog: function () {
                this._oExcelDialog.close();
            },

            formatStatus: function (status) {
                switch (status) {
                    case 1:
                        return "Pendiente";
                    case 2:
                        return "Rechazada";
                    case 3:
                        return "Cancelada";
                    case 4:
                        return "Pronto pago";
                    case 5:
                        return "Finalizada";
                    default:
                        return "None";
                }
            },

            onExportToExcel: function () {
                let oModel = this.getOwnerComponent().getModel("solicitudes")
                var sStartDate = this.getView().getModel("oToolsModel").getProperty("/startDate");
                var sEndDate = this.getView().getModel("oToolsModel").getProperty("/endDate");
                
                // Construir filtros de fecha
                var aFilters = [];
                if (sStartDate && sEndDate) {
                    aFilters.push(new Filter("FECHA", FilterOperator.BT, sStartDate, sEndDate));
                }
                
                // Construir la URL de la consulta
                var sPath = "/solicitud";

                // Realizar la consulta OData
                oModel.read(sPath, {
                    filters: aFilters,
                    success: function (response) {

                        response.results.forEach(function (solicitud) {
                            solicitud.ID_ESTADO = this.formatStatus(solicitud.ID_ESTADO);
                        }.bind(this));

                        var aCols = this.createColumnConfig();
                        var oSettings = {
                            workbook: { columns: aCols },
                            dataSource: response.results,
                            fileName: "Solicitudes.xlsx"
                        };
                        var oSheet = new Spreadsheet(oSettings);
                        oSheet.build().finally(function () {
                            oSheet.destroy();
                        });

                        // Cerrar el diálogo después de la exportación
                        this.onCloseExportDialog();
                    }.bind(this),
                    error: function (error) {
                        // Manejar el error
                        sap.m.MessageToast.show("Error al exportar los datos");
                    }
                });
            },

            createColumnConfig: function () {
                return [
                    {
                        label: 'Solicitud',
                        property: 'ID_SOLICITUD',
                        type: 'string',
                        width: 10
                    },
                    {
                        label: 'Sociedad',
                        property: 'SOCIEDAD_DESC',
                        type: 'string',
                        width: 20
                    },
                    {
                        label: 'Proveedor',
                        property: 'SUPPLIER_DESC',
                        type: 'string',
                        width: 20
                    },
                    {
                        label: 'N° Documento',
                        property: 'DOCUMENT',
                        type: 'string',
                        width: 10
                    },
                    {
                        label: 'Orden de Compra',
                        property: 'ORDEN_COMPRA',
                        type: 'string',
                        width: 10
                    },
                    {
                        label: 'Ref. de Factura',
                        property: 'REFERENCIA',
                        type: 'string',
                        width: 15
                    },
                    {
                        label: 'Importe',
                        property: 'MONEY',
                        type: 'number',
                        width: 10
                    },
                    {
                        label: 'Moneda',
                        property: 'MONEDA',
                        type: 'string',
                        width: 10
                    },
                    {
                        label: 'Fecha Solicitud',
                        property: 'FECHA',
                        type: 'date',
                        width: 10
                    },
                    {
                        label: 'Fecha Pago',
                        property: 'PAYMENT_DATE',
                        type: 'date',
                        width: 10
                    },
                    {
                        label: 'Estado',
                        property: 'ID_ESTADO',
                        type: 'string',
                        width: 10
                    }
                ];
            },

            handleSuggest: function (oEvent) {
                var sQuery = oEvent.getParameter("suggestValue");
      
                if (sQuery.length >= 3) {
                  var oInput = this.byId("supplierInput");
                  var aFilters = [];
                  var oModelProntoPago = this.getView().getModel("prontoPago");
                  var oSupplierModel = this.getView().getModel("supplierInput");
      
                  // Crear los filtros
                  aFilters.push(new sap.ui.model.Filter("Campo", sap.ui.model.FilterOperator.EQ, 'Proveedor'));
                  aFilters.push(new sap.ui.model.Filter("Valor", sap.ui.model.FilterOperator.Contains, sQuery));
      
                  oModelProntoPago.read("/MatchcodesSet", {
                    filters: aFilters,
                    success: function (data) {
                      oSupplierModel.setData(data);
                      oInput.bindAggregation("suggestionRows", {
                        path: "supplierInput>/results",
                        template: new sap.m.ColumnListItem({
                          cells: [
                            new sap.m.Label({ text: "{supplierInput>Valor}" }),
                            new sap.m.Label({ text: "{supplierInput>Descripcion}" })
                          ]
                        })
                      });
      
                    },
                    error: function (oError) {
                      console.log(oError);
                    }
                  });
                } else {
                  this.getView().getModel("supplierInput").setData([]);
                }
              }
            
            
        });
    });
